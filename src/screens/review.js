import { Chess } from 'chess.js';
import { isTyping } from '../ui/keys.js';
import { getGame, saveGame, deleteGame } from '../storage/games-repo.js';
import { createGameAnalyzer } from '../analysis/game-analyzer.js';
import { GRADES, GRADE_LABEL, gradeMoves } from '../analysis/classify.js';
import { loadOpenings } from '../analysis/openings.js';
import { feedbackFor } from '../coach/coach-review.js';
import { uciToSan } from '../analysis/tactics.js';
import { judgeRetry, RETRY_GRADES } from '../analysis/retry-judge.js';
import { terminalEval, evalFromSearch, ANALYSIS_MULTIPV } from '../analysis/analysis-record.js';
import { PHASES, phaseAccuracy, gameRating, gradeCounts, summaryLine, outcomeFor } from '../analysis/game-summary.js';
import { showToast } from '../ui/toast.js';
import { buildPositions } from '../core/replay.js';
import { toMove } from '../core/game-session.js';
import { exportPgn } from '../core/pgn.js';
import { capturedPieces, materialBalance } from '../core/material.js';
import { endMarksFor } from '../core/end-marks.js';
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
import { icon } from '../ui/icons.js';
import { refractGlass, refractGlassAll, refractGlassWhen } from '../ui/glass-refraction.js';
import { downloadText } from '../ui/download.js';
import { confirmDialog } from '../ui/dialog.js';
import { stripPortrait, coachPortrait } from '../ui/portrait.js';
import { getProfile } from '../profile.js';
import { navigate } from '../router.js';
import { getPref, setPref } from '../prefs.js';
import { playerParts, formatDateTime, GRADE_SENTENCE } from '../ui/labels.js';

/** 판에서 끝난 종료 사유: 마지막 국면은 평가하지 않고 결과를 보여준다 */
const BOARD_ENDS = ['checkmate', 'stalemate', 'threefold', 'fifty-move', 'insufficient'];
const ANALYSIS_DEPTH = 16;
const RETRY_DEPTH = 14; // 다시 둬 보기: 내가 둔 수를 이 깊이로 평가한다
const RETRY_BACK_MS = 1100; // 틀린 수를 보여 준 뒤 원래 국면으로 되돌리기까지

/** 받침이 있으면 '이에요', 없으면 '예요'(한글로 끝나지 않으면 '예요') */
function copula(word) {
  const c = word.charCodeAt(word.length - 1);
  return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? '이에요' : '예요';
}

/** chess.js로 국면을 감싸 보드가 둘 수 있는 칸을 알게 한다(다시 둬 보기) */
function playableAt(fen, lastMove) {
  const c = new Chess(fen);
  return {
    fen,
    turn: c.turn() === 'w' ? 'white' : 'black',
    inCheck: c.inCheck(),
    lastMove,
    status: 'ongoing',
    legalDests() {
      const dests = new Map();
      for (const m of c.moves({ verbose: true })) dests.set(m.from, [...(dests.get(m.from) ?? []), m.to]);
      return dests;
    },
  };
}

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
  const regrade = (r) => ({
    ...r,
    // 등급은 저장된 평가에서 다시 매긴다: 예전 기준으로 분석한 게임도 지금 등급(이론·탁월 등)으로 보인다
    grades: gradeMoves(history, positions.map((_, i) => r.evals?.[i] ?? null), fens, { standardStart: !r.startFen }),
  });
  record = regrade(record);
  let analyzer = null; // 분석 중이면 game-analyzer
  let progress = null; // { done, total }
  const last = positions.length - 1;
  let phase = 'summary'; // 'summary' 요약 | 'step' 한 수씩 복기
  let ply = last;
  let explain = false; // 복기: 더 좋은 수(화살표와 글) 보기
  /**
   * 다시 둬 보기: 실수한 수 앞 국면에서 더 좋은 수를 직접 찾아본다. 없으면 null.
   * { i: 다시 둘 수의 번호, state: 'try'|'checking'|'wrong'|'same'|'correct'|'good'|'shown', tries, hint: 0|1,
   *   fen·lastMove: 보드에 보이는 국면(없으면 i번째 수 앞 국면에서 둘 차례), san·grade: 방금 둔 수, timer }
   */
  let retry = null;
  /**
   * 이어 두기(가지): 복기 중 보드에서 직접 둬 보는 임시 판. 없으면 null.
   * { base: 가지가 갈라진 국면 번호, line: 가지에서 둔 수들 [{ san, from, to, color, lan, captured?, fen, label }] }
   * 기보를 누르거나 다음 수로 가면 사라지고 원래 복기로 돌아간다.
   */
  let branch = null;
  let showEval = getPref('showEvalBar');
  let deleted = false;
  let autoTimer = null; // 자동 넘기기
  const myColor = record.myColor ?? null;
  const backHref = `#/game/${record.id}`;

  const root = document.createElement('main');
  root.className = 'play review';
  root.innerHTML = `
    <div class="table" data-table>
      <div class="strip-top" data-strip-top></div>
      <div data-eval></div>
      <div class="board-wrap" data-board-wrap><div class="board" data-board></div></div>
      <div class="strip-bottom" data-strip-bottom></div>
    </div>
    <aside class="side">
      <div class="play-top"><div class="play-exit" data-exit></div><div class="play-acts" data-acts></div></div>
      <div class="side-panel glass rv-panel" data-panel>
        <div class="rv-head">
          <button type="button" class="rv-back" data-back aria-label="요약으로" title="요약으로">${icon('prev', 20)}</button>
          ${icon('review', 20)}<strong>게임 리뷰</strong>
        </div>
        <div class="rv-body">
          <div class="coach-talk rv-talk">
            ${coachPortrait()}
            <div class="coach-bubbles"><div class="bubble" data-say></div></div>
          </div>
          <div class="rv-summary" data-summary>
            <div class="rv-graph" data-graph-slot-summary></div>
            <div data-analysis></div>
            <div data-stats></div>
            ${record.chat?.length ? '<section class="chat chat-readonly" aria-label="대국 채팅 기록"><ol class="chat-log" data-chat-log></ol></section>' : ''}
            <div data-links></div>
          </div>
          <div class="rv-step" data-step hidden>
            <div class="rv-two" data-step-row>
              <button type="button" class="rv-btn" data-explain>${icon('bulb', 18)}<span>더 좋은 수</span></button>
              <button type="button" class="rv-btn" data-retry hidden>${icon('undo', 18)}<span>다시 둬 보기</span></button>
              <button type="button" class="rv-btn rv-primary" data-next><span>다음</span>${icon('arrowRight', 18)}</button>
            </div>
            <div class="rv-two" data-retry-row hidden>
              <button type="button" class="rv-btn" data-retry-hint></button>
              <button type="button" class="rv-btn" data-retry-end></button>
            </div>
            <div class="rv-two" data-branch-row hidden>
              <button type="button" class="rv-btn" data-branch-undo>${icon('undo', 18)}<span>한 수 무르기</span></button>
              <button type="button" class="rv-btn rv-primary" data-branch-end>${icon('close', 18)}<span>리뷰로 돌아가기</span></button>
            </div>
            <p class="rv-tip" data-branch-tip>보드에서 직접 두면 그 자리부터 이어서 둬 볼 수 있어요.</p>
            <div class="rv-moves" data-moves></div>
            <div class="rv-graph" data-graph-slot-step></div>
          </div>
        </div>
      </div>
      <div class="rv-foot" data-foot>
        <button type="button" class="rv-btn" data-new>새 게임</button>
        <button type="button" class="rv-btn rv-primary" data-start>${icon('play', 18)}<span>복기 시작</span></button>
      </div>
      <div data-tools hidden></div>
    </aside>`;
  container.append(root);

  const $ = (sel) => root.querySelector(sel);
  const panelGlass = refractGlass($('[data-panel]'));
  // 맨 위 줄의 나가기·알약은 유리. 기보 카드는 좁은 화면에서만 혼자 떠 있어서 그때만 유리(넓은 화면은 패널 안)
  const topGlass = refractGlassAll([$('[data-exit]'), $('[data-acts]')]);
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

  // 다시 둬 보기 중엔 답을 판정하고, 그 밖(맞힌 뒤 포함)엔 이어 두기 판에 둔다
  const board = createBoardView($('[data-board]'), {
    onMove: (from, to) => (retry && !retrySolved() ? retryMove(from, to) : branchMove(from, to)),
  });
  const moveList = createMoveList($('[data-moves]'));
  const movesGlass = refractGlassWhen($('[data-moves]'), '(max-width: 899px)');
  const evalBar = createEvalBar($('[data-eval]'));
  const stripTop = createPlayerStrip($('[data-strip-top]'));
  const stripBottom = createPlayerStrip($('[data-strip-bottom]'));
  let liveEval = null;

  const graphBox = document.createElement('div');
  const graph = createEvalGraph(graphBox, { onSelect: (p) => openStep(p) });
  const links = createActionLinks($('[data-links]'), () => [
    { label: 'PGN 내보내기', onSelect: exportGame },
    fromGame && { label: '게임으로 돌아가기', onSelect: () => navigate(backHref) },
    { label: '삭제', onSelect: removeGame },
  ]);

  const name = (color) => playerParts(record, color, getProfile().nickname).name;
  const outcome = outcomeFor(record.result, myColor);

  function renderStrips() {
    const caps = capturedPieces(branch ? [...history.slice(0, branch.base), ...branch.line] : history.slice(0, ply));
    const balance = materialBalance(branch ? branchFen() : positions[ply].fen);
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
  const complete = () => record.analysis?.state === 'complete';

  function updateEval() {
    $('[data-eval]').hidden = !showEval;
    $('[data-table]').classList.toggle('eval-off', !showEval);
    // 다시 둬 보기 중엔 실수 앞 국면의 평가(실수 뒤 값이 답을 흘리지 않게)
    const boardEnded = !retry && !branch && ply === last && BOARD_ENDS.includes(record.termination);
    // 이어 두기 판은 저장된 평가가 없다: 실시간으로(끝난 국면이면 바로) 잰다
    const fen = branch ? branchFen() : positions[ply].fen;
    const ended = branch ? terminalEval(fen) : null;
    const stored = branch ? (ended ?? (branch.line.length ? null : evalAt(branch.base))) : evalAt(retry ? retry.i : ply);
    if (branch) showBranchEval(stored);
    // 저장된 평가가 있거나 분석 중이면(엔진을 분석이 쓰고 있다) 실시간 평가를 끈다
    if (stored || boardEnded || analyzer || (!showEval && !branch)) {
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
      liveEval = createLiveEval(getAnalysisEngine(), {
        depth: 18,
        onUpdate: (v) => {
          evalBar.set(v);
          if (branch) showBranchEval(v);
        },
      });
    }
    liveEval.update({ fen, status: 'ongoing' });
  }

  // ----- 요약 -----
  /** 분석 진행률: 막대 폭과 글자만 바꾼다(전체를 다시 그리면 깜빡인다) */
  function renderProgress() {
    const box = $('[data-analysis]');
    if (!analyzer) {
      if (record.status === 'finished' && history.length && !complete()) {
        box.innerHTML = `<button type="button" class="rv-btn rv-wide" data-analyze>${
          record.analysis?.state === 'partial' ? '이어서 분석하기' : '게임 분석하기'
        }</button>`;
        box.querySelector('[data-analyze]').addEventListener('click', startAnalysis);
      } else box.replaceChildren();
      return;
    }
    const pct = progress ? Math.floor((progress.done / progress.total) * 100) : 0;
    if (!box.querySelector('.rv-progress')) {
      box.innerHTML = `<div class="rv-progress"><div class="analysis-progress"><span data-pct></span><button type="button" class="link" data-stop>멈추기</button></div>
        <div class="progress"><div data-bar></div></div></div>`;
      box.querySelector('[data-stop]').addEventListener('click', stopAnalysis);
    }
    box.querySelector('[data-pct]').textContent = `수마다 분석하는 중 ${pct}%`;
    box.querySelector('[data-bar]').style.width = `${pct}%`;
  }

  /** 정확도·레이팅, 단계별 정확도, 등급 개수. 분석 전엔 빈 칸이 깜빡인다 */
  function renderStats() {
    const box = $('[data-stats]');
    if (!history.length || record.status !== 'finished') return box.replaceChildren();
    const done = complete();
    const acc = record.analysis?.accuracy ?? {};
    const sides = myColor ? [myColor, myColor === 'white' ? 'black' : 'white'] : ['white', 'black'];
    const sk = '<span class="rv-sk"></span>';
    const accCard = (c) => `
      <div class="rv-acc">
        <span class="rv-acc-who">${escapeHtml(name(c))}</span>
        <strong class="rv-acc-num">${done && acc[c] != null ? acc[c] : sk}</strong>
        <span class="rv-acc-cap">정확도</span>
        <span class="rv-acc-rating">${done && acc[c] != null ? `게임 레이팅 <b>${gameRating(acc[c])}</b>` : sk}</span>
      </div>`;
    const phases = done ? phaseAccuracy(history, record.evals, fens) : null;
    const cell = (v) => (v == null ? '<span class="rv-ph-none">-</span>' : `<span>${Math.round(v)}</span>`);
    const counts = sides.map((c) => gradeCounts(record.grades, history, c));
    const gradeRows = GRADES.filter((g) => !done || counts.some((x) => x[g])).map(
      (g) => `<div class="rv-gr"><span class="rv-gr-l">${gradeIcon(g)}${GRADE_LABEL[g]}</span>${counts
        .map((x) => `<b class="rv-gr-n${x[g] ? '' : ' zero'}">${done ? (x[g] ?? 0) : sk}</b>`)
        .join('')}</div>`,
    );
    box.innerHTML = `
      <div class="rv-accs">${sides.map(accCard).join('')}</div>
      <div class="rv-table">
        <div class="rv-gr rv-gr-head"><span></span>${sides.map((c) => `<b>${escapeHtml(name(c))}</b>`).join('')}</div>
        ${(phases ?? PHASES).map((p) => `<div class="rv-gr"><span class="rv-gr-l">${p.name}</span>${sides.map((c) => (phases ? cell(p[c]) : sk)).join('')}</div>`).join('')}
      </div>
      <div class="rv-table">${gradeRows.join('')}</div>`;
  }

  // ----- 말풍선 -----
  const moveNo = (i) => `${Math.floor(i / 2) + 1}${history[i].color === 'white' ? '.' : '...'}`;
  const evalText = (ev) => {
    if (!ev) return null;
    if (ev.mate != null) return `${ev.mate > 0 ? '+' : '-'}M${Math.abs(ev.mate)}`;
    const v = ev.cp / 100;
    return `${v > 0 ? '+' : ''}${v.toFixed(1)}`;
  };
  /** ply번째 국면으로 온 수보다 나은 수(엔진 최선)의 SAN. 이미 좋은 수면 null */
  function betterMove(i) {
    const g = record.grades?.[i];
    if (!g || ['brilliant', 'great', 'best', 'book'].includes(g)) return null;
    const best = evalAt(i)?.best;
    if (!best || best === history[i].lan) return null;
    return uciToSan(fens[i], best);
  }

  let sayKey = null;
  function renderSay() {
    const box = $('[data-say]');
    let key;
    let html;
    if (phase === 'summary') {
      const text = analyzer
        ? '수마다 살펴보는 중이에요. 조금만 기다려 주세요.'
        : complete()
          ? summaryLine({ history, grades: record.grades, myColor, outcome, accuracy: myColor ? record.analysis?.accuracy?.[myColor] : null })
          : record.status !== 'finished'
            ? '아직 끝나지 않은 게임이에요. 복기 시작으로 지금까지 둔 수를 볼 수 있어요.'
            : '분석하면 수마다 등급을 매겨 줄게요.';
      key = `s:${text}`;
      html = `<p class="${analyzer ? 'rv-wait' : ''}"></p>`;
      if (key !== sayKey) {
        box.innerHTML = html;
        box.querySelector('p').textContent = text;
      }
    } else if (branch) {
      const from = branch.base;
      const head = from === 0 ? '시작 국면' : `${moveNo(from - 1)} ${history[from - 1].san} 뒤`;
      const text = branch.line.length
        ? branch.line.map((m, k) => (m.color === 'white' || k === 0 ? `${m.label} ${m.san}` : m.san)).join(' ')
        : '보드에서 기물을 움직여 보세요. 양쪽 다 직접 둘 수 있어요.';
      key = `b:${from}:${text}`;
      if (key !== sayKey) {
        box.innerHTML = `<div class="bubble-head rv-say-head"><strong></strong><span class="rv-ev" data-branch-ev></span></div>
          <p class="rv-line"></p><p class="rv-note">기보나 다음 수를 누르면 원래 리뷰로 돌아가요.</p>`;
        box.querySelector('strong').textContent = `이어 두기 · ${head}`;
        box.querySelector('.rv-line').textContent = text;
        showBranchEval(branchEv);
      }
    } else if (retry) {
      const i = retry.i;
      const bestSan = uciToSan(fens[i], evalAt(i).best);
      const san = retry.san;
      const text = {
        try: `${moveNo(i)} ${history[i].san}보다 좋은 수가 있어요. 보드에서 직접 찾아보세요.`,
        checking: `${san}… 어디 볼까요.`,
        wrong: `${san}: ${GRADE_LABEL[retry.grade] ?? ''}${copula(GRADE_LABEL[retry.grade] ?? '수')}. 다시 찾아보세요.${retry.tries >= 2 && !retry.hint ? ' 막히면 힌트를 눌러 보세요.' : ''}`,
        same: `${history[i].san}: 게임에서 둔 그 수예요. 다른 수를 찾아보세요.`,
        correct: `정답이에요! ${san}: 이 국면에서 가장 좋은 수예요. 보드에서 이어서 둬 볼 수도 있어요.`,
        good: `좋은 수예요! 가장 좋은 수는 ${bestSan}였어요. 보드에서 이어서 둬 볼 수도 있어요.`,
        shown: `가장 좋은 수는 ${bestSan}였어요. 보드에서 이어서 둬 볼 수도 있어요.`,
      }[retry.state];
      const grade = ['correct', 'good', 'wrong'].includes(retry.state) ? retry.grade : retry.state === 'shown' ? 'best' : null;
      key = `r:${i}:${retry.state}:${retry.tries}:${text}`;
      if (key !== sayKey) {
        box.innerHTML = `<div class="bubble-head rv-say-head">${grade ? gradeIcon(grade) : ''}<strong></strong></div><p></p>`;
        box.querySelector('strong').textContent = `다시 둬 보기 · ${moveNo(i)}`;
        box.querySelector('p').textContent = text;
      }
    } else if (ply === 0) {
      key = 'p0';
      if (key !== sayKey) box.innerHTML = '<p>시작 국면이에요. 다음을 눌러 첫 수부터 같이 봐요.</p>';
    } else {
      const i = ply - 1;
      const m = history[i];
      const fb = feedbackFor(i, fens, history, getEval);
      const g = record.grades?.[i] ?? fb?.grade ?? null;
      const better = explain ? betterMove(i) : null;
      const alt = better && !fb?.text?.includes(better) ? better : null; // 코치 설명에 이미 있으면 한 번만
      key = `m:${i}:${g}:${alt}:${fb?.text}:${evalText(evalAt(ply))}`;
      if (key !== sayKey) {
        const who = myColor && m.color !== myColor ? `${name(m.color)}의 ` : '';
        const ev = ply === last && BOARD_ENDS.includes(record.termination) ? record.result : evalText(evalAt(ply));
        box.innerHTML = `
          <div class="bubble-head rv-say-head">${g ? gradeIcon(g) : ''}<strong></strong>${ev ? `<span class="rv-ev"></span>` : ''}</div>
          <p data-say-text></p>${alt ? '<p class="rv-alt"></p>' : ''}`;
        box.querySelector('strong').textContent = `${who}${moveNo(i)} ${m.san}${g ? ` ${GRADE_SENTENCE[g]}` : ''}`;
        if (ev) box.querySelector('.rv-ev').textContent = ev;
        box.querySelector('[data-say-text]').textContent = fb?.text ?? (g ? '' : '아직 분석하지 않은 수예요.');
        if (alt) box.querySelector('.rv-alt').textContent = `더 좋은 수: ${alt}`;
      }
    }
    if (key !== sayKey) {
      // 새 말만 살짝 떠오른다
      box.style.animation = 'none';
      void box.offsetWidth;
      box.style.animation = '';
    }
    sayKey = key;
  }

  /** 더 좋은 수 화살표: 방금 둔 수 앞 국면에서 엔진이 고른 수 */
  function renderArrow() {
    const i = ply - 1;
    const best = phase === 'step' && !branch && explain && i >= 0 && betterMove(i) ? evalAt(i).best : null;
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
        record = regrade(p.record);
        progress = p;
        // 진행 중에는 진행률·그래프·보드만 바꾼다(요약 전체를 다시 그리지 않는다)
        renderProgress();
        renderGraph();
        if (phase === 'step') renderStep();
      },
    });
    analyzer = a;
    progress = { done: record.evals?.filter(Boolean).length ?? 0, total: positions.length };
    render();
    try {
      const done = await a.run(record);
      if (done && analyzer === a) record = regrade(done);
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

  function renderGraph() {
    graph.render(record.evals ?? [], { current: phase === 'step' ? ply : -1, grades: record.grades ?? [] });
  }

  let tools = null; // 복기 아래 수 옮기기 줄
  let acts = null;
  function renderStep() {
    const pos = positions[ply];
    if (branch) renderBranchBoard();
    else if (retry) renderRetryBoard();
    else {
      // 복기 중엔 보드에서 바로 둬 볼 수 있다(두면 이어 두기 판이 열린다). 분석 중엔 엔진이 바빠 막는다
      board.sync(playableAt(pos.fen, pos.lastMove), { interactive: phase === 'step' && !analyzer });
      board.setMark(phase === 'step' ? history[ply - 1]?.to : null, phase === 'step' ? record.grades?.[ply - 1] : null);
      board.setEndMarks(ply === last && record.status === 'finished' ? endMarksFor(pos.fen, record.result) : []);
    }
    if (phase === 'step') moveList.render(history, { current: ply, onSelect: go, grades: record.grades });
    renderStrips();
    updateEval();
    renderSay();
    if (!retry && !branch) renderArrow();
    renderGraph();
    tools?.update();
    renderStepButtons();
  }

  function renderStepButtons() {
    $('[data-step-row]').hidden = !!retry || !!branch;
    $('[data-retry-row]').hidden = !retry || !!branch;
    $('[data-branch-row]').hidden = !branch;
    $('[data-branch-tip]').hidden = !!retry || !!branch || analyzer != null;
    const x = $('[data-explain]');
    const canExplain = ply > 0 && !!betterMove(ply - 1);
    const retryable = canRetry(ply - 1);
    // 내가 둔 실수면 '더 좋은 수' 대신 '다시 둬 보기'(답은 그 안의 힌트·정답 보기로)
    x.hidden = retryable;
    $('[data-retry]').hidden = !retryable;
    x.disabled = !canExplain;
    x.setAttribute('aria-pressed', String(explain && canExplain));
    $('[data-next]').disabled = ply === last;
    if (!retry || branch) return;
    const solved = retrySolved();
    const hint = $('[data-retry-hint]');
    // 맞힌 뒤에는 같은 자리를 처음부터 다시 해 볼 수 있다
    hint.innerHTML = solved
      ? `${icon('undo', 18)}<span>다시 해 보기</span>`
      : `${icon(retry.hint ? 'bulbOn' : 'bulb', 18)}<span>${retry.hint ? '정답 보기' : '힌트'}</span>`;
    hint.disabled = retry.state === 'checking';
    const end = $('[data-retry-end]');
    end.classList.toggle('rv-primary', solved);
    end.innerHTML = solved
      ? `<span>${ply < last ? '다음' : '마치기'}</span>${icon('arrowRight', 18)}`
      : `${icon('close', 18)}<span>그만</span>`;
  }

  // ----- 다시 둬 보기 -----
  /** i번째 수를 다시 둬 볼 수 있는지: 분석이 끝났고, 내가 둔(혼자 둔 게임이면 아무) 부정확 이하의 수 */
  function canRetry(i) {
    if (analyzer || i < 0 || !history[i]) return false;
    if (myColor && history[i].color !== myColor) return false;
    return RETRY_GRADES.has(record.grades?.[i]) && !!evalAt(i)?.best;
  }

  function startRetry() {
    if (!canRetry(ply - 1)) return;
    stopAuto();
    explain = false;
    retry = { i: ply - 1, state: 'try', tries: 0, hint: 0, fen: null, lastMove: null, san: '', grade: null, timer: null };
    renderStep();
  }

  function endRetry() {
    clearTimeout(retry?.timer);
    retry = null;
  }

  const retrySolved = () => ['correct', 'good', 'shown'].includes(retry?.state);

  function renderRetryBoard() {
    const r = retry;
    const i = r.i;
    if (r.fen) {
      // 맞힌 뒤엔 그 국면에서 이어서 둘 수 있다(두면 이어 두기 판으로)
      board.sync(playableAt(r.fen, r.lastMove), { interactive: retrySolved() && !analyzer });
    } else {
      board.sync(playableAt(fens[i], positions[i].lastMove), { interactive: true });
    }
    const grade = r.state === 'shown' ? 'best' : r.fen ? r.grade : null;
    board.setMark(grade ? r.lastMove[1] : null, grade);
    board.setEndMarks([]);
    // 힌트: 움직일 기물 칸에 동그라미
    const best = evalAt(i).best;
    board.setShapes(r.hint && !r.fen ? [{ orig: best.slice(0, 2), brush: 'green' }] : []);
  }

  async function retryMove(from, to) {
    const r = retry;
    if (!r || r.fen) return;
    const i = r.i;
    const c = new Chess(fens[i]);
    let mv;
    try {
      mv = c.move({ from, to, promotion: 'q' });
    } catch {
      renderStep();
      return;
    }
    const played = from + to + (mv.promotion ?? '');
    Object.assign(r, { state: 'checking', tries: r.tries + 1, fen: c.fen(), lastMove: [from, to], san: mv.san, grade: null, move: mv });
    renderStep();
    const ask = { before: evalAt(i), mover: history[i].color, played, original: history[i].lan };
    let verdict = judgeRetry({ ...ask, after: null });
    if (!verdict) {
      try {
        const after = terminalEval(c.fen()) ?? evalFromSearch(await getAnalysisEngine().analyze({ fen: c.fen(), depth: RETRY_DEPTH, multipv: ANALYSIS_MULTIPV }));
        verdict = after ? judgeRetry({ ...ask, after }) : null;
      } catch (err) {
        console.error(err);
        showToast('엔진을 불러오지 못해 판정할 수 없어요.');
      }
    }
    if (retry !== r || r.state !== 'checking') return; // 그사이 그만뒀거나 다른 수로 갔다
    if (!verdict) {
      // 판정 못 함(취소 등): 세지 않고 다시 두게 한다
      Object.assign(r, { state: 'try', tries: r.tries - 1, fen: null, lastMove: null });
      renderStep();
      return;
    }
    r.state = verdict.verdict;
    r.grade = verdict.grade;
    renderStep();
    if (r.state === 'wrong' || r.state === 'same') {
      // 둔 수를 잠깐 보여 주고 원래 국면으로 되돌려 다시 두게 한다
      r.timer = setTimeout(() => {
        if (retry !== r) return;
        r.fen = null;
        r.lastMove = null;
        renderStep();
      }, RETRY_BACK_MS);
    }
  }

  function retryHint() {
    const r = retry;
    if (!r || r.state === 'checking') return;
    if (['correct', 'good', 'shown'].includes(r.state)) {
      endRetry();
      startRetry();
      return;
    }
    if (!r.hint) {
      r.hint = 1;
      renderStep();
      return;
    }
    // 정답 보기: 최선의 수를 보드에 둔다
    clearTimeout(r.timer);
    const best = evalAt(r.i).best;
    const c = new Chess(fens[r.i]);
    const mv = c.move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] });
    Object.assign(r, { state: 'shown', fen: c.fen(), lastMove: [mv.from, mv.to], san: mv.san, move: mv });
    renderStep();
  }

  function retryEnd() {
    const solved = retrySolved();
    endRetry();
    if (solved && ply < last) go(ply + 1);
    else renderStep();
  }

  // ----- 이어 두기(가지) -----
  /** 가지 판에 지금 보이는 국면 */
  const branchFen = () => branch.line.at(-1)?.fen ?? fens[branch.base];

  /** 수 번호 글자: '12.' 또는 '12...' */
  function numberLabel(fen) {
    const [, turn, , , , full] = fen.split(' ');
    return `${full}${turn === 'w' ? '.' : '...'}`;
  }

  /** chess.js 수 하나를 가지에 넣을 꼴로 */
  function branchEntry(before, mv, fen) {
    return { ...toMove(mv), fen, label: numberLabel(before) };
  }

  function branchMove(from, to) {
    if (phase !== 'step' || analyzer) return renderStep();
    if (!branch) {
      stopAuto();
      explain = false;
      if (retry) {
        // 다시 둬 보기에서 맞힌 수부터 이어 간다
        const r = retry;
        const first = r.move ? [branchEntry(fens[r.i], r.move, r.fen)] : [];
        endRetry();
        branch = { base: r.i, line: first };
      } else branch = { base: ply, line: [] };
    }
    const before = branchFen();
    const c = new Chess(before);
    let mv;
    try {
      mv = c.move({ from, to, promotion: 'q' });
    } catch {
      return renderStep(); // 둘 수 없는 수: 보드를 되돌린다
    }
    branch.line.push(branchEntry(before, mv, c.fen()));
    renderStep();
  }

  function renderBranchBoard() {
    const fen = branchFen();
    const lastMove = branch.line.at(-1) ? [branch.line.at(-1).from, branch.line.at(-1).to] : positions[branch.base].lastMove;
    board.sync(playableAt(fen, lastMove), { interactive: !analyzer });
    board.setMark(null, null);
    board.setShapes([]);
    board.setEndMarks([]);
  }

  /** 말풍선 머리의 평가 숫자(바뀔 때마다 말풍선을 새로 그리지 않게 글자만 바꾼다) */
  let branchEv = null;
  function showBranchEval(v) {
    branchEv = v;
    const el = $('[data-branch-ev]');
    if (el) el.textContent = v ? (evalText(v) ?? '') : '';
  }

  function branchUndo() {
    if (!branch) return;
    branch.line.pop();
    if (!branch.line.length) endBranch();
    renderStep();
  }

  function endBranch() {
    branch = null;
  }

  function closeBranch() {
    endBranch();
    renderStep();
  }

  function render() {
    root.classList.toggle('rv-stepping', phase === 'step');
    $('[data-summary]').hidden = phase !== 'summary';
    $('[data-step]').hidden = phase !== 'step';
    $('[data-foot]').hidden = phase !== 'summary';
    $('[data-tools]').hidden = phase !== 'step';
    $('[data-back]').hidden = phase !== 'step';
    $(phase === 'step' ? '[data-graph-slot-step]' : '[data-graph-slot-summary]').append(graphBox);
    const start = $('[data-start]');
    start.disabled = !history.length || !!analyzer;
    links.update();
    acts?.update();
    renderProgress();
    renderStats();
    renderStep();
  }

  function go(target) {
    const next = Math.max(0, Math.min(last, target));
    const leaving = branch || retry;
    endBranch(); // 기보나 다른 수로 가면 이어 두기·다시 둬 보기는 끝(원래 복기로)
    endRetry();
    if (next === ply) return leaving ? renderStep() : undefined;
    ply = next;
    if (ply === last) stopAuto();
    renderStep();
  }

  /** 한 수씩 복기로: target 국면에서(기본은 첫 수 뒤) */
  function openStep(target = Math.min(1, last)) {
    phase = 'step';
    ply = Math.max(0, Math.min(last, target));
    render();
  }

  function openSummary() {
    stopAuto();
    endRetry();
    endBranch();
    phase = 'summary';
    ply = last;
    render();
  }

  function toggleAuto() {
    if (autoTimer) return stopAuto();
    if (ply === last) go(0);
    autoTimer = setInterval(() => go(ply + 1), 1300);
    tools?.update();
  }
  function stopAuto() {
    clearInterval(autoTimer);
    autoTimer = null;
    tools?.update();
  }

  function flip() {
    const o = board.orientation === 'white' ? 'black' : 'white';
    board.setOrientation(o);
    evalBar.setOrientation(o);
    renderStep();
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

  function newGame() {
    if (record.mode === 'bot' || record.mode === 'coach') navigate(`#/setup/${record.mode}`);
    else if (record.mode === 'online') navigate('#/online');
    else navigate('#/');
  }

  $('[data-back]').addEventListener('click', openSummary);
  $('[data-start]').addEventListener('click', () => openStep());
  $('[data-new]').addEventListener('click', newGame);
  $('[data-next]').addEventListener('click', () => go(ply + 1));
  $('[data-retry]').addEventListener('click', startRetry);
  $('[data-retry-hint]').addEventListener('click', retryHint);
  $('[data-retry-end]').addEventListener('click', retryEnd);
  $('[data-branch-undo]').addEventListener('click', branchUndo);
  $('[data-branch-end]').addEventListener('click', closeBranch);
  $('[data-explain]').addEventListener('click', () => {
    explain = !explain;
    renderStep();
  });

  // 이어 두기 중 '이전'은 가지에서 한 수 무르기, 나머지는 원래 복기로 돌아간다
  const NAV = { first: () => go(0), prev: () => (branch ? branchUndo() : go(ply - 1)), next: () => go(ply + 1), last: () => go(last) };
  // 복기 아래 유리 줄: 처음·이전·자동·다음·마지막
  tools = createIconBar($('[data-tools]'), () => [
    { id: 'first', icon: 'first', label: '처음', key: 'Home', group: 0, disabled: ply === 0, onSelect: NAV.first },
    { id: 'prev', icon: 'prev', label: '이전 수', key: '←', group: 0, disabled: ply === 0 && !branch, onSelect: NAV.prev },
    { id: 'auto', icon: autoTimer ? 'pause' : 'play', label: autoTimer ? '멈추기' : '자동으로 넘기기', group: 0, onSelect: toggleAuto },
    { id: 'next', icon: 'next', label: '다음 수', key: '→', group: 0, disabled: ply === last && !branch && !retry, onSelect: NAV.next },
    { id: 'last', icon: 'last', label: '마지막', key: 'End', group: 0, disabled: ply === last, onSelect: NAV.last },
  ]);
  // 맨 위 줄: 나가기 | 형세 막대·보드 뒤집기
  createIconBar($('[data-exit]'), () => [{ id: 'exit', icon: 'exit', label: '나가기', group: 0, onSelect: () => navigate('#/') }], { glass: false });
  acts = createIconBar(
    $('[data-acts]'),
    () => [
      {
        id: 'eval',
        icon: showEval ? 'evalOn' : 'eval',
        label: '형세 막대',
        group: 0,
        checked: showEval,
        onSelect: (on) => {
          showEval = on;
          setPref('showEvalBar', on);
          acts.update();
          updateEval();
        },
      },
      { id: 'flip', icon: 'flip', label: '보드 뒤집기', key: 'F', group: 0, onSelect: flip },
    ],
    { glass: false },
  );

  const onKey = (e) => {
    if (isTyping(e) || document.querySelector('.modal-overlay')) return;
    const keys = { f: flip };
    if (phase === 'step') Object.assign(keys, { ArrowLeft: NAV.prev, ArrowRight: NAV.next, Home: NAV.first, End: NAV.last, Escape: branch ? closeBranch : openSummary });
    else if (history.length) Object.assign(keys, { ArrowRight: () => openStep(), Enter: () => !analyzer && openStep() });
    if (keys[e.key]) {
      e.preventDefault();
      keys[e.key]();
    }
  };
  document.addEventListener('keydown', onKey);

  const orientation = myColor ?? 'white';
  board.setOrientation(orientation);
  evalBar.setOrientation(orientation);
  render();
  // 끝난 게임은 들어오자마자 분석한다(이미 분석했으면 그대로)
  if (record.status === 'finished' && history.length && !complete()) startAnalysis();

  return () => {
    analyzer?.stop(); // 채운 데까지는 저장돼 있어 다음에 이어서 분석한다
    analyzer = null;
    stopAuto();
    liveEval?.stop();
    endRetry();
    panelGlass.destroy();
    topGlass.destroy();
    movesGlass.destroy();
    document.removeEventListener('keydown', onKey);
    board.destroy();
  };
}

const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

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
