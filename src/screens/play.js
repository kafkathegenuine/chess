import { isTyping } from '../ui/keys.js';
import { getGame, saveGame, deleteGame } from '../storage/games-repo.js';
import { recordFromSession, sessionFromRecord } from '../core/record.js';
import { getPref, setPref } from '../prefs.js';
import { navigate, setLeaveGuard, go } from '../router.js';
import { getProfile } from '../profile.js';
import { startGame } from '../game-start.js';
import { createBoardView } from '../ui/board-view.js';
import { createMoveList } from '../ui/move-list.js';
import { createEvalBar } from '../ui/eval-bar.js';
import { createPlayerStrip } from '../ui/player-strip.js';
import { createActionLinks } from '../ui/action-links.js';
import { createIconBar } from '../ui/icon-bar.js';
import { mountOnlineElsewhere, onlineHere } from '../ui/online-elsewhere.js';
import { gradeIcon } from '../ui/grade-icons.js';
import { icon } from '../ui/icons.js';
import { showToast } from '../ui/toast.js';
import { openResultCard } from '../ui/result-card.js';
import { gameReward, hintsLeft, awardGame } from '../stars.js';
import { choosePromotion } from '../ui/promotion-dialog.js';
import { confirmDialog, askDialog } from '../ui/dialog.js';
import { stripPortrait, botPortrait } from '../ui/portrait.js';
import { playMoveSound } from '../ui/sound.js';
import { COLOR_LABEL, TERMINATION_LABEL, resultTitle, myOutcome, playerParts, resultHeadline } from '../ui/labels.js';
import { capturedPieces, materialBalance } from '../core/material.js';
import { createLiveEval } from '../analysis/live-eval.js';
import { getAnalysisEngine, getPlayEngine } from '../engine/engines.js';
import { getLevel, botAcceptsDraw } from '../bot/levels.js';
import { createBotPlayer } from '../bot/bot-player.js';
import { createCoachAnalyzer } from '../coach/coach-analyzer.js';
import { evalOrder, gradesFor, lastMyMove, feedbackFor } from '../coach/coach-review.js';
import { GRADE_LABEL } from '../analysis/classify.js';
import { loadOpenings } from '../analysis/openings.js';
import { withAnalysis } from '../analysis/analysis-record.js';
import * as online from '../net/online-game.js';
import { coachFor } from '../coach/coaches.js';
import { moveIdea, aboutMyMove, aboutCoachMove, shouldPause, greeting, farewell } from '../coach/coach-talk.js';
import { openingName } from '../analysis/openings.js';
import { coachPortrait } from '../ui/portrait.js';
import { refractGlass, refractGlassAll } from '../ui/glass-refraction.js';
import { botLine, botEndLine } from '../bot/bot-talk.js';
import { formatClock, LOW_TIME_MS } from '../core/time-control.js';
import { stashClock, withStashedClock } from '../ui/clock-stash.js';
import { endMarksFor } from '../core/end-marks.js';
import { gradeCounts, highlights, outcomeFor } from '../analysis/game-summary.js';

const FLIP_DELAY_MS = 350;
// 무르기·무르기 취소로 두 수(내 수와 봇의 응수)를 움직일 때 사이 간격. 한꺼번에 움직이면 같이 움직이는 것처럼 보인다
const STEP_MS = 280;
// 봇이 수마다 '생각하는' 최소 시간(ms). 엔진 탐색 시간도 여기에 포함된다
const BOT_THINK_MIN_MS = 500;
const BOT_THINK_MAX_MS = 1500;
const EXTERNAL_ENDS = ['resign', 'draw-agreed', 'abandoned', 'left', 'timeout'];
const CLOCK_TICK_MS = 100;
const COACH_DEPTH = 16;
// 코치가 둔 수가 좋지 않을 때 카드에 보이는 말(무엇을 둘지는 알려 주지 않는다)
// 코치전: 내 수의 등급이 나올 때까지 코치는 이만큼 기다린다(그 뒤엔 평가를 기다리지 않고 둔다)
const GRADE_WAIT_MS = 4000;
// 게임이 끝나면 결과 창 칩을 채우려고 바로 분석한다(복기 화면과 같은 깊이)
const EVAL_PREF = { local: 'showEvalBar', bot: 'showEvalBarBot', coach: 'showEvalBarCoach' };

export function mount(container, { id }) {
  let disposed = false;
  let cleanup = null;
  document.body.classList.add('no-nav'); // 대국 중엔 네비게이션 바를 숨긴다(버튼 줄이 그 자리로)
  // 오프닝 데이터는 코치의 '이론' 판정에 쓴다(불러오지 못해도 게임은 연다)
  Promise.all([getGame(id), loadOpenings()])
    .then(([record]) => {
      if (disposed) return;
      if (!record) return mountMissing(container);
      // 진행 중인 온라인 대국은 온라인을 쓰는 탭에서만 둔다(다른 탭에서 두면 기보가 갈라진다)
      if (record.mode === 'online' && record.status === 'ongoing' && !onlineHere()) {
        cleanup = mountOnlineElsewhere(container);
        return;
      }
      cleanup = mountGame(container, record);
    })
    .catch((err) => {
      console.error(err);
      if (!disposed) mountMissing(container, '기록을 불러오지 못했어요.');
    });
  return () => {
    disposed = true;
    document.body.classList.remove('no-nav');
    cleanup?.();
  };
}

function mountGame(container, savedRecord) {
  const initialRecord = savedRecord.mode === 'online' ? savedRecord : withStashedClock(savedRecord);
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
  const hintMode = isCoach || session.mode === 'bot'; // 봇전도 힌트를 쓴다
  const paidHints = session.mode === 'bot'; // 봇전 힌트는 그 판에 걸린 스타를 하나씩 쓴다(stars.js)
  let hintsUsed = initialRecord.hints ?? 0;
  const oppColor = hasOpponent ? (myColor === 'white' ? 'black' : 'white') : null;
  const evalPref = EVAL_PREF[session.mode] ?? 'showEvalBar';
  // 온라인 대국과 봇전에서는 형세(엔진 평가)를 보지 않는다
  const evalAllowed = !isOnline && session.mode !== 'bot';
  const settings = { autoFlip: isLocal && getPref('autoFlip'), showEval: evalAllowed && getPref(evalPref) };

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
      <div class="play-top"><div class="play-exit" data-exit></div><div class="play-acts" data-tools-more></div></div>
      <div class="side-panel glass" data-panel>
        <div class="game-result" data-result hidden>
          <strong data-result-title></strong>
          <span data-result-sub></span>
        </div>
        ${isCoach ? `<div class="coach-talk" data-coach>
          ${coachPortrait(session.botElo)}
          <div class="coach-bubbles" data-bubbles aria-live="polite"></div>
        </div>` : ''}
        ${session.mode === 'bot' ? `<div class="coach-talk bot-talk">
          ${botPortrait(session.botElo)}
          <div class="coach-bubbles" aria-live="polite"><div class="bubble"><p data-bot-say></p></div></div>
        </div>` : ''}
        <div class="side-cap side-cap-moves">기보<span data-opening></span></div>
        <div data-moves></div>
      </div>
      ${isOnline ? '' : '<div data-tools></div>'}
      <button type="button" class="review-go" data-review-go hidden>${icon('review', 20)}<span>게임 리뷰</span></button>
      ${isCoach ? `<div class="ask-bar glass" data-ask-bar>
        <button type="button" class="ask-go" data-ask-go>계속 두기</button>
        <button type="button" class="ask-retry" data-ask-retry>다시 두기</button>
      </div>` : ''}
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
  let clearSaveError = null;
  let stepTimer = null; // 무르기 두 수 사이
  let quietMoves = false; // 무르기·무르기 취소 중(착수 소리 없음)
  let hintFen = null; // 힌트를 보여 준 국면
  let hintLevel = 0; // 0 없음, 1 움직일 기물, 2 최선의 수 화살표

  const board = createBoardView($('[data-board]'), { onMove: handleMove });
  // 아래 유리 버튼 줄은 두기 도구(무르기·무르기 취소·힌트)만. 맨 위 줄 왼쪽에 나가기, 오른쪽 알약에 나머지(형세·뒤집기·무승부·기권).
  // 그 아래 캡션 링크(복기·다시 하기 등)
  const mainBar = createIconBar($('[data-tools]'), () => toolItems().filter((i) => i && i.group === 0));
  const moreBar = createIconBar($('[data-tools-more]'), () => toolItems().filter((i) => i && i.group !== 0 && i.id !== 'exit'), { glass: false });
  const exitBar = createIconBar($('[data-exit]'), () => toolItems().filter((i) => i && i.id === 'exit'), { glass: false });
  const tools = {
    update() {
      mainBar.update();
      moreBar.update();
      exitBar.update();
    },
  };

  // 좁은 화면(코치전): 말풍선을 보드 위 코치 줄 아래로 옮기고, 넓은 화면에선 오른쪽 열 코치 얼굴 옆으로
  const narrow = window.matchMedia('(max-width: 899px)');
  const goReview = () => navigate(`#/review/${session.id}/game`);
  function placeBubbles() {
    const box = $('[data-bubbles]');
    if (!box) return;
    if (narrow.matches) $('[data-table]').insertBefore(box, $('[data-eval]'));
    else $('[data-coach]').append(box);
  }
  placeBubbles();
  narrow.addEventListener('change', placeBubbles);
  $('[data-ask-go]')?.addEventListener('click', () => keepMove());
  $('[data-ask-retry]')?.addEventListener('click', () => doUndo());
  const links = createActionLinks($('[data-links]'), linkItems);
  // 넓은 화면: 말풍선·기보를 담은 유리 패널(크롬 계열은 굴절). 좁은 화면에선 패널 상자가 없다(display: contents)
  const panelGlass = refractGlass($('[data-panel]'));
  // 맨 위 줄의 나가기·알약, 코치가 묻는 '계속 두기·다시 두기' 바도 유리
  const topGlass = refractGlassAll([$('[data-exit]'), $('[data-tools-more]'), $('[data-ask-bar]')]);
  $('[data-review-go]').addEventListener('click', () => goReview());
  const onNarrow = () => links.update(); // 끝난 뒤 '복기하기' 링크는 좁은 화면에만
  narrow.addEventListener('change', onNarrow);

  // ----- 봇 -----
  const botTimeLeft = () => session.clock?.remaining(botColor) ?? Infinity;
  let bot = null;
  if (vsBot) {
    const level = getLevel(session.botElo);
    const engine = getPlayEngine();
    engine.cancel();
    engine.newGame().catch(() => {});
    bot = createBotPlayer({
      engine,
      level,
      // 시계가 있으면 남은 시간이 적을수록 서두른다
      minDelayMs: () => Math.min(BOT_THINK_MIN_MS + Math.random() * (BOT_THINK_MAX_MS - BOT_THINK_MIN_MS), botTimeLeft() / 30),
      onEngineError: () => showToast('엔진을 불러오지 못해 봇이 아무 수나 두고 있어요.'),
    });
  }

  // ----- 국면 평가(코치·봇) -----
  // 코치전은 수마다 평가해 말풍선·등급에 쓴다. 봇전은 화면에 보이지 않게 대국 중에 미리 평가해 둔다:
  // 게임이 끝나면 남은 몇 국면만 평가하면 돼서 결과 창 칩이 바로 뜬다(평가는 기록에 저장돼 복기도 다시 분석하지 않는다).
  // 형세 막대·힌트도 이 평가를 쓴다(같은 분석 엔진을 두 곳에서 부르면 서로 탐색을 취소한다).
  let coach = null;
  if (vsBot) {
    coach = createCoachAnalyzer({
      engine: getAnalysisEngine(),
      depth: COACH_DEPTH,
      onUpdate: onCoachUpdate,
      onError: () => {
        if (disposed) return;
        if (isCoach) showToast('엔진을 불러오지 못해 코치가 평가할 수 없어요.');
        chipsFailed(); // 결과 창이 칩을 기다리는 중이면 칩 없이 둔다(복기 화면에서 다시 분석한다)
      },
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
    tools.update(); // 힌트를 기다리던 중이면 깜빡임을 멈춘다
    persist();
  }

  const moveNo = (i) => `${Math.floor(i / 2) + 1}${session.history[i].color === 'white' ? '.' : '...'}`;
  function setBadge(el, grade) {
    el.className = `grade-label${grade ? '' : ' pending'}`;
    el.innerHTML = grade ? `${gradeIcon(grade)}<span>${GRADE_LABEL[grade]}</span>` : '평가 중';
  }

  // ----- 코치의 말풍선 -----
  // 코치 얼굴 옆에 말풍선이 한두 개: 내 마지막 수에 대한 한마디, 그 뒤 코치가 둔 수의 생각.
  // 내가 큰 실수를 하면 코치는 두기 전에 멈추고 '계속 두기 / 다시 두기'를 묻는다.
  let decidedPly = -1; // 나쁜 수를 그대로 두기로 한 내 수
  let myMoveAt = 0; // 내가 마지막으로 둔 때(등급을 얼마나 기다렸는지)
  let gradeTimer = null;
  // 내가 둔 때를 기억한다. 화면 그리기(봇 차례 확인)보다 먼저 불리게 여기서 등록한다
  let plies = session.history.length;
  const offMyMove = session.on(() => {
    const h = session.history;
    if (h.length === plies + 1 && h[h.length - 1].color === myColor) myMoveAt = Date.now();
    plies = h.length;
  });

  /** 코치가 지금 내 수 때문에 기다리는지: 'grading'(평가 중) | 'ask'(실수, 내 선택을 기다림) | null */
  function coachHold() {
    if (!isCoach || session.status !== 'ongoing' || session.turn !== botColor) return null;
    const i = session.history.length - 1;
    if (i < 0 || session.history[i].color !== myColor) return null;
    const fb = feedbackFor(i, session.fens, session.history, getEval);
    if (!fb.grade) return Date.now() - myMoveAt < GRADE_WAIT_MS ? 'grading' : null;
    return shouldPause(fb.grade) && decidedPly !== i ? 'ask' : null;
  }

  function myMoveText(i) {
    const fb = feedbackFor(i, session.fens, session.history, getEval);
    const idea = moveIdea(session.history[i], session.fens[i], i);
    const opening = fb.grade === 'book' ? openingName(session.fens.slice(0, i + 2)) : null;
    return { fb, text: aboutMyMove(fb, idea, i, opening) };
  }

  function bubbles() {
    const h = session.history;
    const list = [];
    if (session.status === 'finished') {
      const r = session.result;
      const outcome = r === '1/2-1/2' || r === '*' ? 'draw' : (r === '1-0') === (myColor === 'white') ? 'win' : 'loss';
      return [{ key: `end-${h.length}`, text: farewell(outcome) }];
    }
    const i = lastMyMove(h, myColor);
    const j = lastMyMove(h, botColor);
    if (i < 0 && j < 0) return [{ key: 'hello', text: greeting(coachName) }];
    if (i >= 0) {
      const { fb, text } = myMoveText(i);
      const hold = j < i ? coachHold() : null;
      list.push({
        key: `me-${i}`,
        grade: fb.grade,
        move: `${moveNo(i)} ${fb.san}`,
        text: fb.grade ? text : '음, 어디 볼까요…',
        thinking: !fb.grade,
        ask: hold === 'ask',
      });
    }
    if (j > i) {
      const fb = feedbackFor(j, session.fens, session.history, getEval);
      const idea = moveIdea(h[j], session.fens[j], j);
      list.push({ key: `coach-${j}`, who: `${coachName} · ${moveNo(j)} ${h[j].san}`, text: aboutCoachMove(fb.grade, idea, j) });
    } else if (i < 0 && j >= 0) {
      // 내가 흑: 코치가 먼저 뒀다
      const idea = moveIdea(h[j], session.fens[j], j);
      list.push({ key: `coach-${j}`, who: `${coachName} · ${moveNo(j)} ${h[j].san}`, text: aboutCoachMove(null, idea, j) });
    }
    return list;
  }

  /** 실수한 수를 무르지 않고 그대로 두기로 한다 */
  function keepMove() {
    decidedPly = session.history.length - 1;
    render();
  }

  /** 말풍선을 그린다. 같은 말풍선은 그대로 두고(다시 튀어나오지 않게) 바뀐 것만 새로 만든다 */
  function renderCoach() {
    if (!isCoach) return;
    // 마지막 수(나든 코치든)의 등급을 그 기물 위에
    const last = session.history.length - 1;
    board.setMark(session.history[last]?.to, last >= 0 ? feedbackFor(last, session.fens, session.history, getEval).grade : null);
    const box = $('[data-bubbles]');
    const want = bubbles();
    // 좁은 화면: 코치가 내 선택을 기다리는 동안 아래 바가 계속 두기·다시 두기로 바뀐다(말풍선이 커져 보드가 밀리지 않게)
    root.classList.toggle('coach-asking', want.some((b) => b.ask));
    const sig = (b) => JSON.stringify([b.key, b.text, b.grade, b.ask, b.thinking]);
    const have = [...box.children];
    if (have.length === want.length && have.every((el, k) => el.dataset.sig === sig(want[k]))) return;
    const keep = new Map(have.map((el) => [el.dataset.sig, el]));
    box.replaceChildren(...want.map((b) => keep.get(sig(b)) ?? bubbleEl(b, sig(b))));
  }

  function bubbleEl(b, signature) {
    const el = document.createElement('div');
    el.className = `bubble${b.thinking ? ' thinking' : ''}${b.ask ? ' ask' : ''}`;
    el.dataset.sig = signature;
    if (b.move) {
      const head = document.createElement('div');
      head.className = 'bubble-head';
      const badge = document.createElement('span');
      setBadge(badge, b.grade);
      const mv = document.createElement('span');
      mv.className = 'coach-move';
      mv.textContent = b.move;
      head.append(badge, mv);
      el.append(head);
    } else if (b.who) {
      const head = document.createElement('div');
      head.className = 'bubble-head coach-move';
      head.textContent = b.who;
      el.append(head);
    }
    const p = document.createElement('p');
    p.textContent = b.text;
    el.append(p);
    if (b.ask) {
      const row = document.createElement('div');
      row.className = 'bubble-actions';
      const go = document.createElement('button');
      go.type = 'button';
      go.className = 'btn btn-small';
      go.textContent = '계속 두기';
      go.addEventListener('click', keepMove);
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'btn btn-small btn-primary';
      retry.textContent = '다시 두기';
      retry.addEventListener('click', doUndo);
      row.append(go, retry);
      el.append(row);
    }
    return el;
  }

  // 힌트: 1번째는 움직일 기물, 2번째는 최선의 수 화살표. 국면이 바뀌면 사라진다.
  // 봇전도 힌트를 쓴다: 수를 평가하지는 않고, 누를 때만 엔진에 지금 국면의 최선의 수를 묻는다
  let hintBest = null; // 봇전: { fen, best } 엔진이 알려 준 최선의 수
  function canHint() {
    return hintMode && session.status === 'ongoing' && session.turn === myColor && !thinking && !busy;
  }

  /** 힌트 버튼을 누를 수 있나: 봇전은 이번 판에 쓸 스타가 남아 있어야 한다 */
  function canBuyHint() {
    return canHint() && hintShown() < 2 && (!paidHints || hintsLeft(hintsUsed) > 0);
  }

  async function fetchHintBest(fen) {
    try {
      const res = await getAnalysisEngine().analyze({ fen, depth: 14 });
      if (disposed || !res?.bestmove || session.fen !== fen) return;
      hintBest = { fen, best: res.bestmove };
      applyHint();
      tools.update();
    } catch {
      if (!disposed) showToast('엔진을 불러오지 못해 힌트를 줄 수 없어요.');
    }
  }

  /** 힌트를 눌렀는데 엔진의 답(최선의 수)을 아직 모른다 */
  function hintWaiting() {
    if (!hintShown()) return false;
    return !(coach ? getEval(session.fen)?.best : hintBest?.fen === session.fen && hintBest.best);
  }

  /** 평가할 국면 순서. 힌트를 기다리는 중이면 지금 국면을 맨 앞에(미리 분석 줄 뒤에서 기다리지 않게) */
  function wantOrder() {
    const order = evalOrder(session.fens, session.history, myColor);
    if (!hintWaiting()) return order;
    return [session.fen, ...order.filter((f) => f !== session.fen)];
  }

  /** 지금 국면에서 보여 준 힌트 단계(0 없음) */
  function hintShown() {
    return hintFen === session.fen ? hintLevel : 0;
  }

  function showHint() {
    if (!canBuyHint()) return;
    if (paidHints) {
      hintsUsed += 1;
      record = { ...record, hints: hintsUsed }; // 새로고침·무르기를 해도 쓴 스타는 그대로
      enqueueSave(record);
    }
    if (hintFen !== session.fen) {
      hintFen = session.fen;
      hintLevel = 0;
    }
    hintLevel = Math.min(2, hintLevel + 1);
    if (!coach && hintBest?.fen !== session.fen) fetchHintBest(session.fen);
    coach?.want(wantOrder());
    applyHint();
    tools.update();
  }

  function applyHint() {
    if (!hintMode) return;
    if (hintFen !== session.fen || !hintLevel || !canHint()) {
      board.setShapes([]);
      return;
    }
    // 아직 모르면(평가 전·엔진 응답 전) 알게 되면 다시 그린다
    const best = coach ? getEval(session.fen)?.best : hintBest?.fen === session.fen ? hintBest.best : null;
    if (!best) return;
    const orig = best.slice(0, 2);
    board.setShapes(hintLevel === 1 ? [{ orig, brush: 'green' }] : [{ orig, dest: best.slice(2, 4), brush: 'green' }]);
  }

  async function maybeBotMove() {
    if (!bot || thinking || stepTimer || discarded || session.status !== 'ongoing' || session.turn !== botColor) return;
    // 코치전: 내 수의 평가를 잠깐 기다리고, 큰 실수면 내 선택(계속·다시 두기)을 기다린다
    const hold = coachHold();
    if (hold === 'grading') {
      clearTimeout(gradeTimer);
      gradeTimer = setTimeout(() => !disposed && render(), GRADE_WAIT_MS - (Date.now() - myMoveAt) + 20);
    }
    if (hold) return;
    thinking = true;
    render();
    const fen = session.fen;
    const left = botTimeLeft();
    const move = await bot.chooseMove(fen, session.legalMoves(), left < LOW_TIME_MS ? { movetime: Math.max(30, Math.round(left / 40)) } : {});
    thinking = false;
    if (disposed) return;
    if (move && session.fen === fen && session.move(move.from, move.to, move.promotion)) return; // render는 이벤트로
    render();
  }

  function hintLabel() {
    if (hintWaiting()) return '힌트 (생각하는 중…)';
    const more = hintShown() === 1 ? '한 번 더 누르면 수까지' : '';
    if (!paidHints) return more ? `힌트 (${more})` : '힌트';
    const left = hintsLeft(hintsUsed);
    if (!left) return '힌트 (이번 판 스타를 다 썼어요)';
    return `힌트 (스타 1개 · 남은 스타 ${left}개${more ? ` · ${more}` : ''})`;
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
      hintMode && {
        id: 'hint',
        icon: hintShown() ? 'bulbOn' : 'bulb',
        label: hintLabel(),
        waiting: hintWaiting(),
        badge: paidHints ? String(hintsLeft(hintsUsed)) : null,
        key: 'H',
        group: 0,
        disabled: !canBuyHint(),
        onSelect: showHint,
      },
      evalAllowed && {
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
      // 대국 중엔 네비게이션 바가 없으니 여기서 홈으로(진행 중이면 저장 여부를 먼저 묻는다)
      { id: 'exit', icon: 'exit', label: '나가기', group: 2, onSelect: () => go('#/') },
    ];
  }

  // ----- 캡션 링크: 끝난 뒤 할 일, 상대가 끊겼을 때 중단 -----
  function linkItems() {
    const ended = session.status === 'finished';
    // 넓은 화면은 끝나면 아래 줄이 '게임 리뷰' 버튼으로 바뀌고 다시 하기는 결과 창에 있다
    const after = ended && narrow.matches
      ? [
          { label: '복기하기', onSelect: goReview },
          { label: '다시 하기', onSelect: newGame },
        ]
      : [];
    if (isOnline && !ended && online.hasConflict(session.id)) {
      return [...after, { label: '대국 중단 (기록이 상대와 달라짐)', onSelect: abandonOnline }];
    }
    if (isOnline && !ended && !online.opponentConnected(session.id)) {
      return [
        ...after,
        online.canClaimWin(session.id) && { label: '승리로 끝내기 (상대가 돌아오지 않음)', onSelect: claimWinOnline },
        { label: '대국 중단 (상대 연결 끊김)', onSelect: abandonOnline },
      ].filter(Boolean);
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

  /** 온라인: 상대의 연결이 끊겼거나 기보가 갈라졌을 때 결과 없이 끝낸다 */
  async function abandonOnline() {
    const conflict = online.hasConflict(session.id);
    const ok = await confirmDialog({
      title: '대국을 중단할까요?',
      message: conflict ? '대국 기록이 상대와 달라져 이어 둘 수 없어요. 결과 없이 끝나요.' : '상대의 연결이 끊긴 상태예요. 결과 없이 끝나요.',
      okText: '중단',
    });
    if (ok && (conflict || !online.opponentConnected(session.id))) online.abandon();
  }

  /** 온라인: 상대가 1분 넘게 돌아오지 않을 때 승리로 끝낸다 */
  async function claimWinOnline() {
    const ok = await confirmDialog({
      title: '승리로 끝낼까요?',
      message: '상대의 연결이 1분 넘게 끊겨 있어요. 내 승리로 기록돼요.',
      okText: '승리로 끝내기',
    });
    if (ok) online.claimWin();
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
    const id = await startGame({ mode: 'local', time: session.time });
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
    renderClocks();
  }

  // ----- 시계 -----
  function renderClocks() {
    const { clock } = session;
    if (!clock) return;
    const show = (color) => {
      const ms = clock.remaining(color);
      return { text: formatClock(ms), running: clock.side === color, low: ms < LOW_TIME_MS };
    };
    const bottom = board.orientation;
    stripBottom.setClock(show(bottom));
    stripTop.setClock(show(bottom === 'white' ? 'black' : 'white'));
  }

  function tickClock() {
    // 온라인은 시간 초과도 online-game.js가 정한다(이 화면을 떠나 있어도)
    const out = isOnline || discarded ? null : session.clock.flagged();
    if (out) session.flag(out);
    else renderClocks();
  }

  /** 봇·로컬: 떠나는 순간의 시계를 남긴다. 돌아오면 거기서 이어진다 */
  function keepClock() {
    if (!isOnline && !discarded && session.clock && session.status === 'ongoing') stashClock(session);
  }
  const onHide = () => document.hidden && keepClock();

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
    root.classList.toggle('ended', ended);
    $('[data-review-go]').hidden = !ended;
    board.setEndMarks(ended ? endMarksFor(session.fen, session.result) : []);
    if (!ended) return;
    $('[data-result-title]').textContent = endTitle();
    $('[data-result-sub]').textContent = session.termination ? TERMINATION_LABEL[session.termination] : '';
  }

  /** 내 입장 결과(봇·코치·온라인): 'win' | 'loss' | 'draw' | null */
  const myResult = () => (hasOpponent && session.status === 'finished' ? outcomeFor(session.result, myColor) : null);

  /** 봇전: 봇의 한마디(평가 없이). 글이 바뀔 때만 말풍선을 다시 띄운다 */
  function renderBotTalk() {
    const p = $('[data-bot-say]');
    if (!p) return;
    const outcome = myResult();
    const text = session.status === 'finished' ? (outcome ? botEndLine(outcome, { elo: session.botElo }) : '수고했어!') : botLine({ history: session.history, botColor, elo: session.botElo });
    if (p.textContent === text) return;
    p.textContent = text;
    const bubble = p.parentElement;
    bubble.style.animation = 'none';
    void bubble.offsetWidth;
    bubble.style.animation = '';
  }

  function renderOpening() {
    const el = $('[data-opening]');
    const name = session.startFen ? null : openingName(session.fens);
    if (el.textContent !== (name ?? '')) el.textContent = name ?? '';
  }

  // ----- 게임 끝: 결과 창, 결과 창 칩을 채울 분석 -----
  let resultCard = null;
  let endReward = 0; // 이번에 끝난 봇전에서 받은 스타
  let chipsPending = false; // 결과 창이 분석 칩을 기다리는 중

  /** 결과 창 칩: 내 좋은 수 등급 개수(분석이 끝난 기록에서) */
  function fillChips(r) {
    if (!chipsPending) return;
    if (r?.analysis?.state !== 'complete') {
      const done = (r?.evals ?? []).filter(Boolean).length;
      resultCard?.setProgress(done, r?.evals?.length ?? 0);
      return;
    }
    chipsPending = false;
    resultCard?.setHighlights(highlights(gradeCounts(r.grades, session.history, myColor)));
    const outcome = myResult();
    if (session.mode === 'bot' && outcome) resultCard?.setSpeech(botEndLine(outcome, { elo: session.botElo }));
  }

  function openEndCard() {
    const left = isOnline && online.opponentLeft(session.id);
    const outcome = left ? 'win' : myResult();
    // 봇·코치전은 대국 중에 평가해 둔 값으로 칩을 채운다(남은 국면은 평가하는 대로)
    chipsPending = vsBot && session.history.length > 1;
    const speaker =
      outcome && session.mode === 'bot'
        ? { portrait: botPortrait(session.botElo), text: botEndLine(outcome, { analyzing: chipsPending, elo: session.botElo }) }
        : outcome && isCoach
          ? { portrait: coachPortrait(session.botElo), text: farewell(outcome) }
          : null;
    const secondary = vsBot
      ? [
          { label: isCoach ? '다른 코치' : '다른 봇', onSelect: () => navigate(`#/setup/${session.mode}`) },
          { label: '재대국', onSelect: rematch },
        ]
      : isOnline
        ? [{ label: '방 목록', onSelect: () => navigate('#/online') }, { label: '홈으로', onSelect: () => navigate('#/') }]
        : [{ label: '다시 하기', onSelect: newGame }, { label: '홈으로', onSelect: () => navigate('#/') }];
    resultCard?.close();
    resultCard = openResultCard($('[data-board-wrap]'), {
      title: left ? '상대가 나갔습니다' : resultHeadline(session),
      subtitle: left
        ? '기권승하였습니다'
        : [session.termination ? TERMINATION_LABEL[session.termination] : null, session.history.length ? `${Math.ceil(session.history.length / 2)}수` : null]
            .filter(Boolean)
            .join(' · '),
      outcome,
      speaker,
      highlights: chipsPending ? 'loading' : null,
      reward: session.mode === 'bot' && endReward > 0 ? endReward : 0,
      onReview: goReview,
      secondary,
    });
    if (chipsPending) fillChips(record); // 대국 중에 평가해 둔 값으로. 모자라면 나머지를 평가하는 대로 채운다
  }

  /** 엔진을 못 써서 칩을 채울 수 없을 때 */
  function chipsFailed() {
    if (!chipsPending) return;
    chipsPending = false;
    resultCard?.setHighlights(null);
    const outcome = myResult();
    if (session.mode === 'bot' && outcome) resultCard?.setSpeech(botEndLine(outcome, { elo: session.botElo }));
  }

  function stopEndAnalysis() {
    chipsPending = false;
  }

  async function rematch() {
    const id = await startGame({ mode: session.mode, myColor, botElo: session.botElo, time: session.time });
    if (id) navigate(`#/game/${id}`);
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
    if (coach) {
      if (session.status === 'finished') return evalBar.set({ result: session.result });
      const ev = getEval(session.fen);
      if (ev) evalBar.set({ cp: ev.cp, mate: ev.mate, depth: ev.depth });
      else evalBar.pending(); // 새 국면은 평가가 올 때까지 '계산 중'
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
    renderBotTalk();
    renderOpening();
    coach?.want(wantOrder());
    renderCoach();
    applyHint();

    tools.update();
    links.update();
    scheduleAutoFlip();
    if (!busy) updateEval();

    if (ended && !wasFinished) {
      bot?.cancel();
      // 봇전 보상: 이기면 남은 스타(최소 1). 같은 게임은 한 번만 받는다(무르기로 다시 끝내도)
      if (paidHints && !discarded) endReward = awardGame(session.id, gameReward(myResult(), hintsUsed));
      openEndCard();
    } else if (!ended && wasFinished) {
      // 무르기로 게임이 다시 열리면 결과 창과 분석을 바로 멈춘다
      resultCard?.close();
      resultCard = null;
      stopEndAnalysis();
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
    if (coach) {
      record = withCoachEvals(record);
      fillChips(record);
    }
    enqueueSave(record);
  }

  /** 기록을 저장 줄에 세운다(대국 중 저장과 끝난 뒤 분석 저장이 순서대로) */
  function enqueueSave(snapshot) {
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
  let clockTimer = null;
  if (session.clock) {
    if (!isOnline) session.runClock(); // 저장된 게임은 멈춰 있다: 화면을 연 지금부터 흐른다
    clockTimer = setInterval(tickClock, CLOCK_TICK_MS);
    window.addEventListener('pagehide', keepClock);
    document.addEventListener('visibilitychange', onHide);
  }
  render();

  return () => {
    keepClock();
    clearInterval(clockTimer);
    window.removeEventListener('pagehide', keepClock);
    document.removeEventListener('visibilitychange', onHide);
    disposed = true;
    clearTimeout(flipTimer);
    clearTimeout(stepTimer);
    clearTimeout(gradeTimer);
    offMyMove();
    resultCard?.close();
    panelGlass.destroy();
    topGlass.destroy();
    narrow.removeEventListener('change', onNarrow);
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
    narrow.removeEventListener('change', placeBubbles);
    mainBar.destroy();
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
