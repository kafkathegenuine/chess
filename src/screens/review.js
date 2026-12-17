import { isTyping } from '../ui/keys.js';
import { getGame, saveGame, deleteGame } from '../storage/games-repo.js';
import { createGameAnalyzer } from '../analysis/game-analyzer.js';
import { GRADE_LABEL, gradeMoves } from '../analysis/classify.js';
import { loadOpenings, openingName } from '../analysis/openings.js';
import { feedbackFor } from '../coach/coach-review.js';
import { showToast } from '../ui/toast.js';
import { buildPositions } from '../core/replay.js';
import { exportPgn } from '../core/pgn.js';
import { capturedPieces, materialBalance } from '../core/material.js';
import { createLiveEval } from '../analysis/live-eval.js';
import { getAnalysisEngine } from '../engine/engines.js';
import { createBoardView } from '../ui/board-view.js';
import { createMoveList } from '../ui/move-list.js';
import { createEvalBar } from '../ui/eval-bar.js';
import { createPlayerStrip } from '../ui/player-strip.js';
import { createActionLinks } from '../ui/action-links.js';
import { createEvalGraph } from '../ui/eval-graph.js';
import { gradeIcon } from '../ui/grade-icons.js';
import { createIconBar } from '../ui/icon-bar.js';
import { downloadText } from '../ui/download.js';
import { confirmDialog } from '../ui/dialog.js';
import { stripPortrait } from '../ui/portrait.js';
import { getProfile } from '../profile.js';
import { navigate } from '../router.js';
import { getPref, setPref } from '../prefs.js';
import { playerParts, TERMINATION_LABEL, resultTitle, myOutcome, formatDateTime } from '../ui/labels.js';

/** 판에서 끝난 종료 사유: 마지막 국면은 평가하지 않고 결과를 보여준다 */
const BOARD_ENDS = ['checkmate', 'stalemate', 'threefold', 'fifty-move', 'insufficient'];
const ANALYSIS_DEPTH = 16;

export function mount(container, { id, from }) {
  let disposed = false;
  let cleanup = null;
  document.body.classList.add('no-nav'); // 복기 중엔 네비게이션 바를 숨긴다(버튼 줄이 그 자리로)
  Promise.all([getGame(id), loadOpenings()])
    .then(([record]) => {
      if (disposed) return;
      if (!record) return mountMissing(container);
      cleanup = mountReview(container, record, { fromGame: from === 'game' });
    })
    .catch((err) => {
      console.error(err);
      if (!disposed) mountMissing(container);
    });
  return () => {
    disposed = true;
    document.body.classList.remove('no-nav');
    cleanup?.();
  };
}

function mountReview(container, initialRecord, { fromGame }) {
  let record = initialRecord;
  const { history, positions } = buildPositions(record);
  const fens = positions.map((p) => p.fen);
  // 등급은 저장된 평가에서 다시 매긴다: 예전 기준으로 분석한 게임도 지금 등급(이론·탁월 등)으로 보인다
  record = {
    ...record,
    grades: gradeMoves(history, positions.map((_, i) => record.evals?.[i] ?? null), fens, { standardStart: !record.startFen }),
  };
  let analyzer = null; // 분석 중이면 game-analyzer
  let progress = null; // { done, total }
  let showBest = getPref('showBestArrow');
  const last = positions.length - 1;
  let ply = last;
  let showEval = getPref('showEvalBar');
  let deleted = false;

  // 게임 화면에서 왔으면 게임으로 돌아가는 화살표를 둔다(기록은 사이드바에 있다)
  const backHref = `#/game/${record.id}`;

  const root = document.createElement('main');
  root.className = 'play review';
  root.innerHTML = `
    <div class="table" data-table>
      <div class="strip-top" data-strip-top></div>
      <div data-eval></div>
      <div class="board-wrap"><div class="board" data-board></div></div>
      <div class="strip-bottom" data-strip-bottom></div>
    </div>
    <aside class="side">
      <div class="game-result">
        <strong data-result-title></strong>
        <span data-result-sub></span>
      </div>
      <div class="analysis" data-analysis></div>
      <div data-graph></div>
      <div class="coach-card" data-card hidden>
        <div class="coach-head"><span class="grade-label" data-grade></span><span class="coach-move" data-card-move></span></div>
        <p class="coach-text" data-card-text></p>
      </div>
      <div class="side-cap">기보</div>
      <div data-moves></div>
      <div data-tools></div>
      ${record.chat?.length ? '<section class="chat chat-readonly" aria-label="대국 채팅 기록"><ol class="chat-log" data-chat-log></ol></section>' : ''}
      <div data-links></div>
    </aside>`;
  container.append(root);

  const $ = (sel) => root.querySelector(sel);
  // 온라인 대국의 채팅 기록(읽기만)
  if (record.chat?.length) {
    const log = $('[data-chat-log]');
    for (const m of record.chat) {
      const li = document.createElement('li');
      li.className = m.mine ? 'chat-msg mine' : 'chat-msg';
      li.textContent = String(m.text ?? '');
      if (m.at) li.title = new Date(m.at).toLocaleString();
      log.append(li);
    }
    log.scrollTop = log.scrollHeight;
  }
  const outcome = myOutcome(record);
  $('[data-result-title]').textContent = outcome ?? resultTitle(record);
  const opening = record.startFen ? null : openingName(fens);
  $('[data-result-sub]').textContent = [
    record.termination ? TERMINATION_LABEL[record.termination] : null,
    formatDateTime(record.createdAt),
    opening,
  ]
    .filter(Boolean)
    .join(' · ');

  const board = createBoardView($('[data-board]'), { onMove: () => {} });
  const moveList = createMoveList($('[data-moves]'));
  const evalBar = createEvalBar($('[data-eval]'));
  const stripTop = createPlayerStrip($('[data-strip-top]'));
  const stripBottom = createPlayerStrip($('[data-strip-bottom]'));
  let liveEval = null;

  const graph = createEvalGraph($('[data-graph]'), { onSelect: (p) => go(p) });
  const links = createActionLinks($('[data-links]'), () => [
    {
      label: '형세 보기',
      checked: showEval,
      onSelect: (on) => {
        showEval = on;
        setPref('showEvalBar', on);
        updateEval();
      },
    },
    {
      label: '최선 수 보기',
      checked: showBest,
      onSelect: (on) => {
        showBest = on;
        setPref('showBestArrow', on);
        renderArrow();
      },
    },
    { label: 'PGN 내보내기', onSelect: exportGame },
    fromGame && { label: '게임으로 돌아가기', onSelect: () => navigate(backHref) },
    { label: '삭제', onSelect: removeGame },
  ]);

  function renderStrips() {
    const pos = positions[ply];
    const caps = capturedPieces(history.slice(0, ply));
    const balance = materialBalance(pos.fen);
    const info = (color) => ({
      ...playerParts(record, color, getProfile().nickname),
      portrait: stripPortrait(record, color, getProfile().avatar),
      color,
      captured: caps[color],
      lead: color === 'white' ? balance : -balance,
    });
    const bottom = board.orientation;
    stripBottom.render(info(bottom));
    stripTop.render(info(bottom === 'white' ? 'black' : 'white'));
  }

  const evalAt = (i) => record.evals?.[i] ?? null;
  const getEval = (fen) => evalAt(fens.indexOf(fen));

  function updateEval() {
    $('[data-eval]').hidden = !showEval;
    $('[data-table]').classList.toggle('eval-off', !showEval);
    const boardEnded = ply === last && BOARD_ENDS.includes(record.termination);
    const stored = evalAt(ply);
    // 저장된 평가가 있거나 분석 중이면(엔진을 분석이 쓰고 있다) 실시간 평가를 끈다
    if (!showEval || stored || boardEnded || analyzer) {
      liveEval?.stop();
      liveEval = null;
      if (!showEval) return;
      if (boardEnded) evalBar.set({ result: record.result });
      else if (stored) evalBar.set(stored);
      else evalBar.reset();
      return;
    }
    if (!liveEval) {
      evalBar.reset();
      liveEval = createLiveEval(getAnalysisEngine(), { depth: 18, onUpdate: (v) => evalBar.set(v) });
    }
    liveEval.update({ fen: positions[ply].fen, status: 'ongoing' });
  }

  /** 분석 상태: 버튼 / 진행률 / 정확도 */
  function renderAnalysis() {
    const box = $('[data-analysis]');
    const a = record.analysis ?? {};
    if (analyzer) {
      const pct = progress ? Math.floor((progress.done / progress.total) * 100) : 0;
      box.innerHTML = `
        <div class="analysis-progress"><span>분석 중 ${pct}%</span><button type="button" class="link" data-stop>멈추기</button></div>
        <div class="progress"><div style="width:${pct}%"></div></div>`;
      box.querySelector('[data-stop]').addEventListener('click', stopAnalysis);
      return;
    }
    if (a.state === 'complete' && a.accuracy) {
      box.innerHTML = `
        <div class="accuracy">
          <div><span class="accuracy-value">${a.accuracy.white ?? '-'}</span><span class="accuracy-cap">백 정확도</span></div>
          <div><span class="accuracy-value">${a.accuracy.black ?? '-'}</span><span class="accuracy-cap">흑 정확도</span></div>
        </div>`;
      return;
    }
    if (record.status !== 'finished' || history.length === 0) {
      box.innerHTML = '';
      return;
    }
    box.innerHTML = `<button type="button" class="btn btn-primary btn-wide" data-analyze>${
      a.state === 'partial' ? '이어서 분석하기' : '게임 분석하기'
    }</button>`;
    box.querySelector('[data-analyze]').addEventListener('click', startAnalysis);
  }

  /** 방금 둔 수(ply번째 국면으로 온 수)의 등급과 설명 */
  function renderCard() {
    const card = $('[data-card]');
    const fb = ply > 0 ? feedbackFor(ply - 1, fens, history, getEval) : null;
    card.hidden = !fb?.grade;
    if (card.hidden) return;
    const badge = $('[data-grade]');
    badge.innerHTML = `${gradeIcon(fb.grade)}<span>${GRADE_LABEL[fb.grade]}</span>`;
    const m = history[ply - 1];
    $('[data-card-move]').textContent = `${Math.floor((ply - 1) / 2) + 1}${m.color === 'white' ? '.' : '...'} ${m.san}`;
    $('[data-card-text]').textContent = fb.text;
  }

  /** 지금 국면에서 엔진이 고른 최선의 수 */
  function renderArrow() {
    const best = showBest ? evalAt(ply)?.best : null;
    board.setShapes(best ? [{ orig: best.slice(0, 2), dest: best.slice(2, 4), brush: 'green' }] : []);
  }

  async function startAnalysis() {
    if (analyzer) return;
    liveEval?.stop();
    liveEval = null;
    const a = createGameAnalyzer({
      engine: getAnalysisEngine(),
      depth: ANALYSIS_DEPTH,
      save: (r) => (deleted ? Promise.resolve(r) : saveGame(r)), // 삭제한 뒤에는 다시 저장하지 않는다
      onProgress: (p) => {
        if (analyzer !== a) return;
        record = p.record;
        progress = p;
        render();
      },
    });
    analyzer = a;
    progress = { done: record.evals?.filter(Boolean).length ?? 0, total: positions.length };
    render();
    try {
      const done = await a.run(record);
      if (done && analyzer === a) record = done;
    } catch (err) {
      console.error(err);
      if (analyzer === a) showToast('엔진을 불러오지 못해 분석할 수 없어요.');
    }
    if (analyzer !== a) return;
    analyzer = null;
    progress = null;
    render();
  }

  function stopAnalysis() {
    const a = analyzer;
    analyzer = null;
    progress = null;
    a?.stop();
    render();
  }

  let tools = null; // 아래 수 옮기기 버튼 줄(NAV를 만든 뒤에 만든다)
  function render() {
    const pos = positions[ply];
    board.sync({ ...pos, status: 'finished' }, { interactive: false });
    board.setMark(history[ply - 1]?.to, record.grades?.[ply - 1]);
    moveList.render(history, { current: ply, onSelect: go, grades: record.grades });
    renderStrips();
    graph.render(record.evals ?? [], { current: ply, grades: record.grades ?? [] });
    links.update();
    tools?.update();
    updateEval();
    renderAnalysis();
    renderCard();
    renderArrow();
  }

  function go(target) {
    const next = Math.max(0, Math.min(last, target));
    if (next === ply) return;
    ply = next;
    render();
  }

  function flip() {
    const o = board.orientation === 'white' ? 'black' : 'white';
    board.setOrientation(o);
    evalBar.setOrientation(o);
    renderStrips();
  }

  async function removeGame() {
    const ok = await confirmDialog({ title: '이 게임을 삭제할까요?', message: '삭제하면 되돌릴 수 없어요.', okText: '삭제' });
    if (!ok) return;
    deleted = true;
    analyzer?.stop();
    analyzer = null;
    await deleteGame(record.id);
    navigate('#/');
  }

  function exportGame() {
    const date = formatDateTime(record.createdAt).slice(0, 10).replaceAll('.', '-');
    downloadText(`chess-${date}-${record.id.slice(0, 8)}.pgn`, exportPgn(record));
  }

  const NAV = { first: () => go(0), prev: () => go(ply - 1), next: () => go(ply + 1), last: () => go(last) };
  // 기보 아래 유리 버튼 줄(대국 화면과 같은 모양): 수 옮기기 | 보드 뒤집기
  tools = createIconBar($('[data-tools]'), () => [
    { id: 'first', icon: 'first', label: '처음', key: 'Home', group: 0, disabled: ply === 0, onSelect: NAV.first },
    { id: 'prev', icon: 'prev', label: '이전 수', key: '←', group: 0, disabled: ply === 0, onSelect: NAV.prev },
    { id: 'next', icon: 'next', label: '다음 수', key: '→', group: 0, disabled: ply === last, onSelect: NAV.next },
    { id: 'last', icon: 'last', label: '마지막', key: 'End', group: 0, disabled: ply === last, onSelect: NAV.last },
    { id: 'flip', icon: 'flip', label: '보드 뒤집기', key: 'F', group: 1, onSelect: flip },
    // 복기 중엔 네비게이션 바가 없으니 여기서 홈으로
    { id: 'exit', icon: 'exit', label: '나가기', group: 2, onSelect: () => navigate('#/') },
  ]);

  const onKey = (e) => {
    if (isTyping(e) || document.querySelector('.modal-overlay')) return;
    const keys = { ArrowLeft: NAV.prev, ArrowRight: NAV.next, Home: NAV.first, End: NAV.last, f: flip };
    if (keys[e.key]) {
      e.preventDefault();
      keys[e.key]();
    }
  };
  document.addEventListener('keydown', onKey);

  const orientation = record.myColor ?? 'white';
  board.setOrientation(orientation);
  evalBar.setOrientation(orientation);
  render();

  return () => {
    analyzer?.stop(); // 채운 데까지는 저장돼 있어 다음에 이어서 분석한다
    analyzer = null;
    liveEval?.stop();
    document.removeEventListener('keydown', onKey);
    board.destroy();
  };
}

function mountMissing(container) {
  const root = document.createElement('main');
  root.className = 'missing';
  root.innerHTML = `
    <div class="missing-inner">
      <h1>게임을 찾을 수 없어요</h1>
      <p class="muted">삭제되었거나 없는 게임이에요.</p>
      <a class="btn btn-primary" href="#/">새 게임</a>
    </div>`;
  container.append(root);
}
