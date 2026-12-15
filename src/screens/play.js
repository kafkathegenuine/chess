import { isTyping } from '../ui/keys.js';
import { getGame, saveGame, deleteGame } from '../storage/games-repo.js';
import { recordFromSession, sessionFromRecord } from '../core/record.js';
import { getPref, setPref } from '../prefs.js';
import { navigate, setLeaveGuard } from '../router.js';
import { getProfile } from '../profile.js';
import { startGame } from '../game-start.js';
import { createBoardView } from '../ui/board-view.js';
import { createMoveList } from '../ui/move-list.js';
import { createEvalBar } from '../ui/eval-bar.js';
import { createPlayerStrip } from '../ui/player-strip.js';
import { createActionLinks } from '../ui/action-links.js';
import { createIconBar } from '../ui/icon-bar.js';
import { gradeIcon } from '../ui/grade-icons.js';
import { icon } from '../ui/icons.js';
import { showToast } from '../ui/toast.js';
import { openResultCard } from '../ui/result-card.js';
import { choosePromotion } from '../ui/promotion-dialog.js';
import { confirmDialog, askDialog } from '../ui/dialog.js';
import { stripPortrait } from '../ui/portrait.js';
import { playMoveSound } from '../ui/sound.js';
import { COLOR_LABEL, TERMINATION_LABEL, resultTitle, myOutcome, playerParts } from '../ui/labels.js';
import { capturedPieces, materialBalance } from '../core/material.js';
import { createLiveEval } from '../analysis/live-eval.js';
import { getAnalysisEngine, getPlayEngine } from '../engine/engines.js';
import { getLevel, botAcceptsDraw } from '../bot/levels.js';
import { createBotPlayer } from '../bot/bot-player.js';
import { createCoachAnalyzer } from '../coach/coach-analyzer.js';
import { evalOrder, gradesFor, lastMyMove, feedbackFor } from '../coach/coach-review.js';
import { GRADE_LABEL, BAD_GRADES } from '../analysis/classify.js';
import { loadOpenings } from '../analysis/openings.js';
import { withAnalysis } from '../analysis/analysis-record.js';
import * as online from '../net/online-game.js';
import { coachFor } from '../coach/coaches.js';

const FLIP_DELAY_MS = 350;
// 무르기·무르기 취소로 두 수(내 수와 봇의 응수)를 움직일 때 사이 간격. 한꺼번에 움직이면 같이 움직이는 것처럼 보인다
const STEP_MS = 280;
// 봇이 수마다 '생각하는' 최소 시간(ms). 엔진 탐색 시간도 여기에 포함된다
const BOT_THINK_MIN_MS = 500;
const BOT_THINK_MAX_MS = 1500;
const EXTERNAL_ENDS = ['resign', 'draw-agreed', 'abandoned'];
const COACH_DEPTH = 16;
// 코치가 둔 수가 좋지 않을 때 카드에 보이는 말(무엇을 둘지는 알려 주지 않는다)
const REPLY_NOTE = {
  inaccuracy: '코치도 조금 흔들렸어요.',
  mistake: '코치가 실수했어요. 기회를 찾아보세요.',
  miss: '코치가 기회를 놓쳤어요.',
  blunder: '코치가 큰 실수를 했어요. 놓치지 마세요!',
};
const EVAL_PREF = { local: 'showEvalBar', bot: 'showEvalBarBot', coach: 'showEvalBarCoach' };

export function mount(container, { id }) {
  let disposed = false;
  let cleanup = null;
  // 오프닝 데이터는 코치의 '이론' 판정에 쓴다(불러오지 못해도 게임은 연다)
  Promise.all([getGame(id), loadOpenings()])
    .then(([record]) => {
      if (disposed) return;
      if (!record) return mountMissing(container);
      cleanup = mountGame(container, record);
    })
    .catch((err) => {
      console.error(err);
      if (!disposed) mountMissing(container, '기록을 불러오지 못했어요.');
    });
  return () => {
    disposed = true;
    cleanup?.();
  };
}

function mountGame(container, initialRecord) {
  const isOnline = initialRecord.mode === 'online';
  // 온라인 대국은 수 보내기·받기·저장을 online-game.js가 맡고, 여기서는 같은 세션을 그리기만 한다
  const session = isOnline ? online.attach(initialRecord) : sessionFromRecord(initialRecord);
  const isCoach = session.mode === 'coach';
  const coachName = isCoach ? (coachFor(session.botElo)?.name ?? '코치') : '';
  const vsBot = session.mode === 'bot' || isCoach; // 코치 모드도 상대는 봇
  const hasOpponent = vsBot || isOnline; // 내 색이 정해진 대국
  const isLocal = session.mode === 'local';
  const myColor = session.myColor;
  const botColor = vsBot ? (myColor === 'white' ? 'black' : 'white') : null;
  const oppColor = hasOpponent ? (myColor === 'white' ? 'black' : 'white') : null;
  const evalPref = EVAL_PREF[session.mode] ?? 'showEvalBar';
  // 온라인 대국에서는 형세(엔진 평가)를 보지 않는다
  const settings = { autoFlip: isLocal && getPref('autoFlip'), showEval: !isOnline && getPref(evalPref) };

  const root = document.createElement('main');
  root.className = isOnline ? 'play play-online' : 'play';
  root.innerHTML = `
    <div class="table" data-table>
      <div class="strip-top" data-strip-top></div>
      <div data-eval></div>
      <div class="board-wrap" data-board-wrap><div class="board" data-board></div></div>
      <div class="strip-bottom" data-strip-bottom></div>
    </div>
    <aside class="side">
      <div class="game-result" data-result hidden>
        <strong data-result-title></strong>
        <span data-result-sub></span>
      </div>
      <div class="coach-card" data-coach hidden aria-live="polite">
        <div class="coach-mine" data-coach-mine>
          <div class="coach-head"><span class="grade-badge" data-grade></span><span class="coach-move" data-coach-move></span></div>
          <p class="coach-text" data-coach-text></p>
        </div>
        <div class="coach-reply" data-reply hidden>
          <div class="coach-head"><span class="coach-who" data-reply-who></span><span class="coach-move" data-reply-move></span><span class="grade-badge" data-reply-grade></span></div>
          <p class="coach-text" data-reply-text></p>
        </div>
        <div class="action-links coach-links">
          <button type="button" class="link" data-retry hidden>다시 두기</button>
        </div>
      </div>
      <div class="side-cap">기보</div>
      <div data-moves></div>
      ${isOnline ? '' : '<div data-tools></div>'}
      ${isOnline ? `<section class="chat" data-chat aria-label="채팅">
        <ol class="chat-log" data-chat-log aria-live="polite"></ol>
        <form class="chat-form" data-chat-form>
          <input type="text" class="chat-input" data-chat-input maxlength="${online.CHAT_MAX}" autocomplete="off" enterkeyhint="send" placeholder="메시지 보내기" aria-label="채팅 메시지" />
          <button type="submit" class="chat-send" data-chat-send aria-label="보내기" title="보내기">${icon('send', 18)}</button>
        </form>
      </section>
      <div data-tools></div>` : ''}
      <div data-links></div>
    </aside>`;
  container.append(root);

  const $ = (sel) => root.querySelector(sel);
  const moveList = createMoveList($('[data-moves]'));
  const evalBar = createEvalBar($('[data-eval]'));
  const stripTop = createPlayerStrip($('[data-strip-top]'));
  const stripBottom = createPlayerStrip($('[data-strip-bottom]'));


  let disposed = false;
  let flipTimer = null;
  let busy = false; // 승격 선택 중
  let thinking = false; // 봇이 수를 고르는 중
  let drawPending = false; // 봇이 무승부 제안을 검토 중
  let wasFinished = session.status === 'finished';
  let liveEval = null;
  let clearFlash = null;
  let clearSaveError = null;
  let stepTimer = null; // 무르기 두 수 사이
  let quietMoves = false; // 무르기·무르기 취소 중(착수 소리 없음)
  let hintFen = null; // 힌트를 보여 준 국면
  let hintLevel = 0; // 0 없음, 1 움직일 기물, 2 최선의 수 화살표

  const board = createBoardView($('[data-board]'), { onMove: handleMove });
  // 기보 아래 아이콘 버튼 줄(무르기·힌트·형세·무승부·기권)과 그 아래 캡션 링크(복기·다시 하기 등)
  const tools = createIconBar($('[data-tools]'), toolItems);
  const links = createActionLinks($('[data-links]'), linkItems);

  // ----- 봇 -----
  let bot = null;
  if (vsBot) {
    const level = getLevel(session.botElo);
    const engine = getPlayEngine();
    engine.cancel();
    engine.setOptions({ UCI_LimitStrength: true, UCI_Elo: level.uciElo }).catch(() => {});
    engine.newGame().catch(() => {});
    bot = createBotPlayer({
      engine,
      level,
      minDelayMs: () => BOT_THINK_MIN_MS + Math.random() * (BOT_THINK_MAX_MS - BOT_THINK_MIN_MS),
      onEngineError: () => showToast('엔진을 불러오지 못해 봇이 아무 수나 두고 있어요.'),
    });
  }

  // ----- 코치 -----
  let coach = null;
  if (isCoach) {
    coach = createCoachAnalyzer({
      engine: getAnalysisEngine(),
      depth: COACH_DEPTH,
      onUpdate: onCoachUpdate,
      onError: () => showToast('엔진을 불러오지 못해 코치가 평가할 수 없어요.'),
    });
    const fens = session.fens;
    (initialRecord.evals ?? []).forEach((ev, i) => coach.seed(fens[i], ev)); // 이어하기: 저장된 평가를 다시 쓴다
  }
  const getEval = (fen) => coach?.get(fen) ?? null;

  function onCoachUpdate() {
    if (disposed) return;
    renderMoves();
    renderCoach();
    updateEval();
    applyHint();
    persist();
  }

  const moveNo = (i) => `${Math.floor(i / 2) + 1}${session.history[i].color === 'white' ? '.' : '...'}`;
  function setBadge(el, grade) {
    el.className = `grade-label${grade ? '' : ' pending'}`;
    el.innerHTML = grade ? `${gradeIcon(grade)}<span>${GRADE_LABEL[grade]}</span>` : '평가 중';
  }

  // 코치 카드: 위는 내 마지막 수, 아래는 그 뒤 코치가 둔 수
  function renderCoach() {
    if (!isCoach) return;
    const i = lastMyMove(session.history, myColor);
    const j = lastMyMove(session.history, botColor);
    const showReply = j > i;
    $('[data-coach]').hidden = i < 0 && !showReply; // 첫 수 전에는 보일 것이 없다
    $('[data-coach-mine]').hidden = i < 0;
    $('[data-reply]').hidden = !showReply;
    if (i >= 0) {
      const fb = feedbackFor(i, session.fens, session.history, getEval);
      setBadge($('[data-grade]'), fb.grade);
      $('[data-coach-move]').textContent = `${moveNo(i)} ${fb.san}`;
      $('[data-coach-text]').textContent = fb.text ?? '';
      $('[data-retry]').hidden = !BAD_GRADES.has(fb.grade) || !canUndo();
    }
    if (showReply) {
      const fb = feedbackFor(j, session.fens, session.history, getEval);
      $('[data-reply-who]').textContent = coachName;
      $('[data-reply-move]').textContent = `${moveNo(j)} ${fb.san}`;
      setBadge($('[data-reply-grade]'), fb.grade);
      // 코치의 설명은 코치 입장이라 그대로 보이지 않는다. 코치가 흔들렸을 때만 기회를 알린다(답은 힌트로)
      $('[data-reply-text]').textContent = REPLY_NOTE[fb.grade] ?? '';
    }
  }

  // 힌트: 1번째는 움직일 기물, 2번째는 최선의 수 화살표. 국면이 바뀌면 사라진다.
  function canHint() {
    return isCoach && session.status === 'ongoing' && session.turn === myColor && !thinking && !busy;
  }

  /** 지금 국면에서 보여 준 힌트 단계(0 없음) */
  function hintShown() {
    return hintFen === session.fen ? hintLevel : 0;
  }

  function showHint() {
    if (!canHint()) return;
    if (hintFen !== session.fen) {
      hintFen = session.fen;
      hintLevel = 0;
    }
    hintLevel = Math.min(2, hintLevel + 1);
    applyHint();
    tools.update();
  }

  function applyHint() {
    if (!isCoach) return;
    if (hintFen !== session.fen || !hintLevel || !canHint()) {
      board.setShapes([]);
      return;
    }
    const best = getEval(session.fen)?.best; // 아직 평가 전이면 평가가 오면 다시 그린다
    if (!best) return;
    const orig = best.slice(0, 2);
    board.setShapes(hintLevel === 1 ? [{ orig, brush: 'green' }] : [{ orig, dest: best.slice(2, 4), brush: 'green' }]);
  }

  async function maybeBotMove() {
    if (!bot || thinking || stepTimer || discarded || session.status !== 'ongoing' || session.turn !== botColor) return;
    thinking = true;
    render();
    const fen = session.fen;
    const move = await bot.chooseMove(fen, session.legalMoves());
    thinking = false;
    if (disposed) return;
    if (move && session.fen === fen && session.move(move.from, move.to, move.promotion)) return; // render는 이벤트로
    render();
  }

  // ----- 아이콘 버튼 줄 -----
  function toolItems() {
    const ended = session.status === 'finished';
    const myTurn = !vsBot || session.turn === myColor;
    if (isOnline) {
      const offered = online.drawOffered(session.id);
      const asked = online.takebackRequested(session.id);
      return [
        {
          id: 'takeback',
          icon: 'undo',
          label: asked ? '무르기 요청함' : '무르기 요청',
          group: 0,
          disabled: busy || ended || !online.canRequestTakeback(session.id),
          onSelect: () => online.requestTakeback(),
        },
        {
          id: 'draw',
          icon: 'handshake',
          label: offered ? '무승부 제안함' : '무승부 제안',
          group: 2,
          disabled: busy || ended || !online.canOfferDraw(session.id),
          onSelect: () => online.offerDraw(),
        },
        { id: 'resign', icon: 'flag', label: '기권', group: 2, danger: true, disabled: busy || ended, onSelect: resign },
        { id: 'exit', icon: 'exit', label: '나가기', group: 2, onSelect: exitOnline },
      ];
    }
    return [
      { id: 'undo', icon: 'undo', label: '무르기', key: 'Ctrl+Z', group: 0, disabled: !canUndo(), onSelect: doUndo },
      { id: 'redo', icon: 'redo', label: '무르기 취소', key: 'Ctrl+Y', group: 0, disabled: !canRedo(), onSelect: doRedo },
      isCoach && {
        id: 'hint',
        icon: hintShown() ? 'bulbOn' : 'bulb',
        label: hintShown() === 1 ? '힌트 (한 번 더 누르면 수까지)' : '힌트',
        key: 'H',
        group: 0,
        disabled: !canHint() || hintShown() === 2,
        onSelect: showHint,
      },
      {
        id: 'eval',
        icon: settings.showEval ? 'evalOn' : 'eval',
        label: '형세 보기',
        group: 1,
        checked: settings.showEval,
        onSelect: (on) => {
          settings.showEval = on;
          setPref(evalPref, on);
          updateEval();
        },
      },
      isLocal && {
        id: 'autoflip',
        icon: 'autoflip',
        label: '자동 뒤집기',
        group: 1,
        checked: settings.autoFlip,
        onSelect: (on) => {
          settings.autoFlip = on;
          setPref('autoFlip', on);
          scheduleAutoFlip();
        },
      },
      {
        id: 'draw',
        icon: 'handshake',
        label: vsBot ? '무승부 제안' : '무승부',
        group: 2,
        disabled: busy || ended || drawPending || (vsBot && (!myTurn || thinking)),
        onSelect: offerDraw,
      },
      { id: 'resign', icon: 'flag', label: '기권', group: 2, danger: true, disabled: busy || ended, onSelect: resign },
    ];
  }

  // ----- 캡션 링크: 끝난 뒤 할 일, 상대가 끊겼을 때 중단 -----
  function linkItems() {
    const ended = session.status === 'finished';
    const after = ended
      ? [
          { label: '복기하기', onSelect: () => navigate(`#/review/${session.id}/game`) },
          { label: '다시 하기', onSelect: newGame },
        ]
      : [];
    if (isOnline && !ended && !online.opponentConnected(session.id)) {
      return [...after, { label: '대국 중단 (상대 연결 끊김)', onSelect: abandonOnline }];
    }
    return after;
  }

  // ----- 사람의 수 -----
  async function handleMove(from, to) {
    if (session.isPromotion(from, to) && getPref('autoQueen')) {
      session.move(from, to, 'q');
      return;
    }
    if (session.isPromotion(from, to)) {
      busy = true;
      render();
      const piece = await choosePromotion(session.turn);
      busy = false;
      if (piece) session.move(from, to, piece);
      render(); // 취소했으면 보드를 원래 위치로 되돌린다
      return;
    }
    if (!session.move(from, to)) render();
  }

  // ----- 무르기 / 무르기 취소 -----
  // 봇 대전에서는 내 차례로 돌아가도록 봇의 응수와 내 수를 함께 되돌린다.
  // 봇이 생각 중이면(내 수만 둔 상태) 생각을 멈추고 내 수만 되돌린다.
  function canUndo() {
    if (isOnline) return false;
    if (busy || stepTimer || EXTERNAL_ENDS.includes(session.termination)) return false;
    if (!vsBot) return session.history.length > 0;
    return session.history.some((m) => m.color === myColor); // 봇의 첫 수만 있으면 무를 게 없다
  }

  function canRedo() {
    return !isOnline && !busy && !thinking && !stepTimer && session.canRedo;
  }

  // 무르기·무르기 취소는 소리 없이. 두 수를 움직일 때는 하나씩, 사이에 STEP_MS를 둔다(그 사이 봇은 두지 않는다)
  function quietly(fn) {
    quietMoves = true;
    try {
      return fn();
    } finally {
      quietMoves = false;
    }
  }
  function stepTwice(step) {
    stepTimer = setTimeout(() => {
      stepTimer = null;
      if (disposed) return;
      quietly(step);
      render(); // 두 번째가 움직인 게 없어도 버튼·봇 차례를 다시 본다
    }, STEP_MS);
    quietly(step);
  }

  function doUndo() {
    if (!canUndo()) return;
    if (thinking) bot.cancel();
    if (isCoach) record = { ...record, coach: { retries: (record.coach?.retries ?? 0) + 1 } };
    if (vsBot && session.turn === myColor) stepTwice(() => session.takeBack(1)); // 봇의 응수 먼저, 그다음 내 수
    else quietly(() => session.takeBack(1));
  }

  function doRedo() {
    if (!canRedo()) return;
    if (vsBot) stepTwice(() => session.replay(1)); // 봇 대전: 내 수, 그다음 봇의 응수
    else quietly(() => session.replay(1));
  }

  // ----- 무승부·기권 -----
  async function offerDraw() {
    if (!vsBot) {
      if (await confirmDialog({ title: '무승부로 끝낼까요?', okText: '무승부' })) session.agreeDraw();
      return;
    }
    // 봇: 현재 국면을 평가해 봇이 불리하지 않으면 거절, 동등하거나 불리하면 수락
    drawPending = true;
    render();
    const fen = session.fen;
    let line = getEval(fen);
    if (!line) {
      try {
        line = (await getAnalysisEngine().analyze({ fen, depth: 12 }))?.lines[0] ?? null;
      } catch {
        line = null;
      }
    }
    drawPending = false;
    if (disposed || session.fen !== fen || session.status !== 'ongoing') return render();
    if (line && botAcceptsDraw(line, botColor)) {
      session.agreeDraw();
    } else {
      showToast(line ? '봇이 무승부 제안을 거절했어요.' : '봇이 답하지 않았어요. 다시 제안해 보세요.');
      render();
    }
  }

  async function resign() {
    if (isOnline) {
      if (await confirmDialog({ title: '기권할까요?', message: '패배로 기록돼요.', okText: '기권' })) online.resign();
      return;
    }
    if (vsBot) {
      if (await confirmDialog({ title: '기권할까요?', message: '패배로 기록돼요.', okText: '기권' })) {
        session.resign(myColor);
      }
      return;
    }
    const who = COLOR_LABEL[session.turn];
    if (await confirmDialog({ title: `${who}이 기권할까요?`, message: '둘 차례인 쪽이 기권해요.', okText: '기권' })) {
      session.resign(session.turn);
    }
  }

  /** 온라인: 상대의 연결이 끊겼을 때 결과 없이 끝낸다 */
  async function abandonOnline() {
    const ok = await confirmDialog({
      title: '대국을 중단할까요?',
      message: '상대의 연결이 끊긴 상태예요. 결과 없이 끝나요.',
      okText: '중단',
    });
    if (ok && !online.opponentConnected(session.id)) online.abandon();
  }

  /**
   * 사이드바로 다른 화면에 갈 때. 대전 중이면 저장할지 묻는다.
   * 네: 이미 저장된 그대로 나간다(홈의 이어하기). 아니요: 이 게임을 지우고 나간다.
   * @returns {Promise<boolean>} 홈으로 갈지
   */
  async function leaveGame() {
    if (session.status === 'finished') return true;
    if (isOnline) return true; // 온라인 대국은 다른 화면에 있어도 계속된다(사이드바의 이어하기)
    const save = await askDialog({ title: '대전이 진행 중입니다.', message: '저장하시겠습니까?' });
    if (save === null || disposed) return false;
    if (!save) {
      discarded = true; // 지운 뒤에 봇의 수 등으로 다시 저장되지 않게
      bot?.cancel();
      await saveChain.catch(() => {});
      await deleteGame(session.id).catch((err) => console.error('게임을 지우지 못했어요', err));
    }
    return true;
  }

  async function newGame() {
    if (isOnline) return navigate('#/online'); // 다음 판은 방 목록에서
    if (!isLocal) return navigate(`#/setup/${session.mode}`);
    const id = await startGame({ mode: 'local' });
    if (id) navigate(`#/game/${id}`);
  }

  // ----- 그리기 -----
  function applyOrientation(color) {
    board.setOrientation(color);
    evalBar.setOrientation(color);
    renderStrips();
  }

  function flip() {
    clearTimeout(flipTimer);
    applyOrientation(board.orientation === 'white' ? 'black' : 'white');
  }

  function scheduleAutoFlip() {
    clearTimeout(flipTimer);
    if (!settings.autoFlip || session.status === 'finished') return;
    if (board.orientation === session.turn) return;
    flipTimer = setTimeout(() => applyOrientation(session.turn), FLIP_DELAY_MS);
  }

  function renderStrips() {
    const caps = capturedPieces(session.history);
    const balance = materialBalance(session.fen);
    const ongoing = session.status === 'ongoing';
    const profile = getProfile();
    const offline = isOnline && ongoing && !online.opponentConnected(session.id);
    const info = (color) => ({
      ...playerParts(session, color, profile.nickname),
      ...(offline && color === oppColor ? { sub: '연결 끊김', subTone: 'offline' } : {}),
      portrait: stripPortrait(session, color, profile.avatar),
      color,
      captured: caps[color],
      lead: color === 'white' ? balance : -balance,
      toMove: ongoing && session.turn === color,
      thinking: thinking && color === botColor,
    });
    const bottom = board.orientation;
    stripBottom.render(info(bottom));
    stripTop.render(info(bottom === 'white' ? 'black' : 'white'));
  }

  /** 기보. 코치 모드는 양쪽 수 모두 등급 표시 */
  function renderMoves() {
    if (!isCoach) return moveList.render(session.history);
    moveList.render(session.history, { grades: gradesFor(session.fens, session.history, getEval) });
  }

  function endTitle() {
    return myOutcome(session) ?? resultTitle(session);
  }

  function renderResult() {
    const ended = session.status === 'finished';
    $('[data-result]').hidden = !ended;
    if (!ended) return;
    $('[data-result-title]').textContent = endTitle();
    $('[data-result-sub]').textContent = session.termination ? TERMINATION_LABEL[session.termination] : '';
  }

  function updateEval() {
    const on = settings.showEval;
    $('[data-eval]').hidden = !on;
    $('[data-table]').classList.toggle('eval-off', !on);
    if (!on) {
      liveEval?.stop();
      liveEval = null;
      return;
    }
    if (isCoach) {
      if (session.status === 'finished') return evalBar.set({ result: session.result });
      const ev = getEval(session.fen);
      if (ev) evalBar.set({ cp: ev.cp, mate: ev.mate, depth: ev.depth });
      return;
    }
    if (!liveEval) {
      evalBar.reset();
      liveEval = createLiveEval(getAnalysisEngine(), { depth: 18, onUpdate: (v) => evalBar.set(v) });
    }
    liveEval.update(session);
  }

  function render() {
    if (disposed) return;
    const ended = session.status === 'finished';
    const myTurn = !hasOpponent || session.turn === myColor;
    if (busy) board.lock();
    else board.sync(session, { interactive: myTurn && !thinking });
    renderMoves();
    renderStrips();
    renderResult();
    if (isCoach) coach.want(evalOrder(session.fens, session.history, myColor));
    renderCoach();
    applyHint();

    tools.update();
    links.update();
    scheduleAutoFlip();
    if (!busy) updateEval();

    if (ended && !wasFinished) {
      bot?.cancel();
      const left = isOnline && online.opponentLeft(session.id);
      clearFlash?.();
      clearFlash = openResultCard(root, {
        title: left ? '상대가 나갔습니다' : endTitle(),
        subtitle: left
          ? '기권승하였습니다'
          : [session.termination ? TERMINATION_LABEL[session.termination] : null, session.history.length ? `${Math.ceil(session.history.length / 2)}수` : null]
              .filter(Boolean)
              .join(' · '),
        result: session.result,
        onReview: () => navigate(`#/review/${session.id}/game`),
        onAgain: newGame,
      });
    } else if (!ended && wasFinished) {
      clearFlash?.(); // 무르기로 게임이 다시 열리면 바로 지운다
    }
    wasFinished = ended;
    maybeBotMove();
  }

  // 변경마다 기록을 갱신해 순서대로 저장한다. 수 없이 끝난 게임은 남기지 않는다.
  let record = initialRecord;
  let saveChain = Promise.resolve();
  let discarded = false; // 나가면서 이 게임을 지웠다
  function persist() {
    if (discarded || isOnline) return; // 온라인 대국은 online-game.js가 저장한다
    record = recordFromSession(session, record);
    if (isCoach) record = withCoachEvals(record);
    const snapshot = record;
    saveChain = saveChain
      .then(() =>
        snapshot.status === 'finished' && snapshot.evals.length === 1 ? deleteGame(snapshot.id) : saveGame(snapshot),
      )
      .then(() => {
        clearSaveError?.();
        clearSaveError = null;
      })
      .catch((err) => {
        console.error('저장 실패', err);
        if (!disposed && !clearSaveError) {
          clearSaveError = showToast('저장하지 못했어요. 새로고침하면 이 게임이 사라질 수 있어요.', { persist: true });
        }
      });
  }

  /** 코치가 평가한 값으로 evals·grades·정확도를 채운다(design.md 5장) */
  function withCoachEvals(r) {
    const evals = session.fens.map((fen, i) => getEval(fen) ?? r.evals[i] ?? null);
    return withAnalysis(r, session.history, evals, session.fens);
  }

  const offRender = session.on(render);
  const offPersist = session.on(persist);
  const offGuard = setLeaveGuard(leaveGame); // 사이드바로 나갈 때 저장할지 묻는다
  window.addEventListener('profile-changed', renderStrips);

  // 착수 소리: 수가 하나 늘었을 때만(무르기·되돌리기는 조용히)
  let soundPlies = session.history.length;
  const offSound = session.on(() => {
    const n = session.history.length;
    if (n === soundPlies + 1 && !quietMoves && getPref('moveSound')) playMoveSound({ capture: Boolean(session.history[n - 1].captured) });
    soundPlies = n;
  });

  const offOnline = isOnline
    ? online.onOnlineChange(() => {
        render();
        renderChat();
      })
    : () => {};

  // ----- 채팅(온라인) -----
  let chatShown = 0;
  function renderChat() {
    if (!isOnline || disposed) return;
    const msgs = online.getChat(session.id) ?? initialRecord.chat ?? [];
    const log = $('[data-chat-log]');
    if (msgs.length < chatShown) {
      log.replaceChildren();
      chatShown = 0;
    }
    const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 24;
    for (const m of msgs.slice(chatShown)) {
      const li = document.createElement('li');
      li.className = m.mine ? 'chat-msg mine' : 'chat-msg';
      li.textContent = m.text;
      li.title = new Date(m.at).toLocaleTimeString();
      log.append(li);
    }
    if (msgs.length > chatShown && (atBottom || msgs[msgs.length - 1]?.mine || chatShown === 0)) {
      log.scrollTop = log.scrollHeight;
    }
    chatShown = msgs.length;
    if (!msgs.length && !log.children.length) {
      const li = document.createElement('li');
      li.className = 'chat-empty';
      li.textContent = '상대에게 인사해 보세요.';
      log.append(li);
    } else {
      log.querySelector('.chat-empty')?.remove();
    }
    const input = $('[data-chat-input]');
    const can = online.canChat(session.id);
    input.disabled = !can;
    $('[data-chat-send]').disabled = !can;
    input.placeholder = can ? '메시지 보내기' : '상대가 접속해 있지 않아요';
  }
  if (isOnline) {
    $('[data-chat-form]').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $('[data-chat-input]');
      if (online.sendChat(session.id, input.value)) input.value = '';
      input.focus(); // 휴대폰에서 보내기를 눌러도 키보드가 닫히지 않게
    });
    renderChat();

  }

  // 온라인 '나가기': 두는 중이면 기권하고 방 목록으로
  async function exitOnline() {
    if (session.status === 'ongoing') {
      const ok = await confirmDialog({ title: '대국에서 나갈까요?', message: '나가면 기권패로 기록돼요.', okText: '나가기' });
      if (!ok || disposed) return;
      if (session.status === 'ongoing') online.leave();
    }
    navigate('#/online');
  }

  // 대국 신청을 수락하며 이 게임(봇·코치·로컬)을 끝냈다: 더 두거나 저장하지 않는다
  const onGameClosed = (e) => {
    if (e.detail !== session.id || isOnline) return;
    discarded = true;
    bot?.cancel();
    coach?.stop();
    board.lock();
  };
  window.addEventListener('game-closed', onGameClosed);
  $('[data-retry]').addEventListener('click', doUndo);

  const onKey = (e) => {
    if (isTyping(e) || document.querySelector('.modal-overlay')) return;
    if (e.key === 'f' && !e.ctrlKey && !e.metaKey) flip();
    if (e.key === 'h' && !e.ctrlKey && !e.metaKey) showHint();
    if (!(e.ctrlKey || e.metaKey)) return;
    const key = e.key.toLowerCase();
    if (key === 'y' || (key === 'z' && e.shiftKey)) {
      e.preventDefault();
      doRedo();
    } else if (key === 'z') {
      e.preventDefault();
      doUndo();
    }
  };
  document.addEventListener('keydown', onKey);

  const initial = hasOpponent ? myColor : settings.autoFlip ? session.turn : 'white';
  board.setOrientation(initial);
  evalBar.setOrientation(initial);
  render();

  return () => {
    disposed = true;
    clearTimeout(flipTimer);
    clearTimeout(stepTimer);
    clearFlash?.();
    clearSaveError?.();
    bot?.cancel();
    coach?.stop();
    liveEval?.stop();
    document.removeEventListener('keydown', onKey);
    offRender();
    offPersist();
    offGuard();
    offSound();
    offOnline();
    window.removeEventListener('game-closed', onGameClosed);
    window.removeEventListener('profile-changed', renderStrips);
    board.destroy();
  };
}

function mountMissing(container, message = '삭제되었거나 없는 게임이에요.') {
  const root = document.createElement('main');
  root.className = 'missing';
  root.innerHTML = `
    <div class="missing-inner">
      <h1>게임을 찾을 수 없어요</h1>
      <p class="muted"></p>
      <a class="btn btn-primary" href="#/">홈으로</a>
    </div>`;
  root.querySelector('p').textContent = message;
  container.append(root);
}
