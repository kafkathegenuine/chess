import { GameSession } from '../core/game-session.js';
import { recordFromSession, sessionFromRecord } from '../core/record.js';
import { saveGame, getGame, deleteGame, getOngoingGame } from '../storage/games-repo.js';
import { navigate } from '../router.js';
import { openModal, button } from '../ui/dialog.js';
import { showToast } from '../ui/toast.js';
import { avatarPortrait } from '../ui/portrait.js';
import { onMessage, sendTo, setBusy, isOnline, getStatus } from './lobby.js';
import { planSync, parseLan, cleanChat, takebackPlies, validTakeback, CHAT_MAX } from './sync.js';

/**
 * 온라인 대국. 진행 중인 온라인 게임 하나(current)를 화면과 상관없이 여기서 들고 있는다.
 * 게임 화면은 attach()로 같은 GameSession을 받아 그리기만 하고, 수 보내기·받기·저장은 여기서 한다.
 *
 * 메시지(t):
 *  (대국을 여는 방 메시지는 rooms.js)
 *  move {gameId, ply, lan, clk}  한 수. ply는 이 수의 순번(0부터), clk은 둔 사람의 남은 시간(ms, 시계가 있을 때)
 *  end {gameId, termination, result}   기권·중단·시간 초과
 *  draw {gameId} / draw-re {gameId, accept}   무승부 제안과 답
 *  tb {gameId, len, plies} / tb-re {gameId, len, accept}   무르기 요청과 답. len은 요청할 때의 수 개수, plies는 되돌릴 수(1~2)
 *  sync {gameId, moves, clock, end, reply}    다시 만났을 때 서로의 수 목록을 맞춘다
 *  chat {gameId, text}           대국 중 채팅(끝난 뒤에도 다음 게임 전까지 가능)
 */
export { CHAT_MAX };
const CHAT_KEEP = 300; // 게임마다 남기는 메시지 수
// 상대의 연결이 이만큼 끊겨 있으면 남은 쪽이 승리로 끝낼 수 있다(지는 쪽이 창을 닫아 패배를 피하지 못하게)
export const CLAIM_AFTER_MS = 60_000;
// 시간 초과는 시간을 다 쓴 쪽이 스스로 알린다. 상대가 알려 오지 않으면(창을 닫음) 이만큼 더 기다렸다가 내가 끝낸다:
// 마지막 순간에 둔 수가 오는 중일 수 있다
export const FLAG_GRACE_MS = 3000;
const RESYNC_MS = 8000; // 끊겼다 다시 만나 수를 맞추는 데 넉넉한 시간

let current = null; // adopt()가 만드는 진행 중 온라인 게임 상태(필드 설명은 adopt 안에)
const listeners = new Set();


function notify() {
  for (const fn of listeners) fn();
}

/** 화면 갱신용(상대 연결 상태, 무승부 제안 중 등). @returns 해제 함수 */
export function onOnlineChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function viewing(id) {
  return location.hash === `#/game/${id}`;
}

function oppName(c = current) {
  return c?.opponent?.nickname || '상대';
}

// ----- 현재 게임 -----

function release() {
  if (current?.chatSave) persist(current); // 미뤄 둔 채팅 저장을 마친다
  clearTimeout(current?.claimTimer);
  clearTimeout(current?.flagTimer);
  current?.off();
  current = null;
}

function adopt(record) {
  if (current?.session.id === record.id) return current.session;
  release();
  const session = sessionFromRecord(record);
  current = {
    session,
    record,
    opponent: record.opponent,
    saveChain: Promise.resolve(),
    known: session.history.length,
    remote: false,
    discarded: false,
    drawOut: false, // 내가 무승부를 제안하고 답을 기다리는 중
    drawIn: null, // 상대의 무승부 제안 창 { close }
    tbOut: null, // 내가 보낸 무르기 요청 { len, plies }
    tbIn: null, // 상대의 무르기 요청 창 { close }
    // 거절은 그 국면에서만 유효하다: 다음 수가 나올 때까지 같은 제안·요청을 다시 보내지 않고, 와도 묻지 않고 거절한다
    // (거절당하자마자 다시 보내 상대 화면에 창을 계속 띄우지 못하게). 값은 거절된 때의 수 개수
    drawDeniedAt: -1, // 내 무승부 제안이 거절됨
    tbDeniedAt: -1, // 내 무르기 요청이 거절됨
    drawDeclinedAt: -1, // 내가 상대의 무승부 제안을 거절함
    tbDeclinedAt: -1, // 내가 상대의 무르기 요청을 거절함
    chat: Array.isArray(record.chat) ? record.chat : [],
    chatSave: null, // 미뤄 둔 채팅 저장 타이머
    tb: Number.isInteger(record.takebacks) ? record.takebacks : 0, // 이 대국에서 무르기를 한 횟수
    conflict: false, // 두 쪽의 기보가 서로 다르게 갈라졌다(맞출 수 없다)
    offlineSince: null, // 상대의 연결이 끊긴 때(ms)
    flagTimer: null, // 시간이 다 되는 때
    flagHold: 0, // 이때까지는 상대를 시간 초과로 끝내지 않는다
    claimTimer: null, // 승리로 끝낼 수 있게 되는 때에 화면을 다시 그린다
    off: null,
  };
  current.off = session.on(onSessionChange);
  setBusy(session.status === 'ongoing');
  watchClock(current);
  if (session.status === 'ongoing' && isOnline(current.opponent?.userId)) sendSync(false);
  else if (session.status === 'ongoing') markOffline(current); // 열었을 때 이미 상대가 없다
  notify();
  return session;
}

/** 흐르는 쪽의 시간이 다 되는 때에 끝낸다. 내 시간은 바로, 상대 시간은 FLAG_GRACE_MS 뒤에 */
function watchClock(c) {
  clearTimeout(c.flagTimer);
  const { clock, myColor } = c.session;
  const side = clock?.side;
  if (!side || c.session.status !== 'ongoing') return;
  const wait = clock.raw(side) + (side === myColor ? 0 : FLAG_GRACE_MS);
  const again = (ms) => (c.flagTimer = setTimeout(() => watchClock(c), ms));
  if (wait > 0) return again(Math.min(wait + 20, 60_000));
  if (side !== myColor) {
    // 끊겨 있던 쪽이 나일 수 있다(연결 끊김, 폰이 잠들었다 깸, 창을 다시 엶): 그사이 상대가 둔 수를 받을 시간을 준다
    const late = !c.flagHold && wait < -2000;
    if (getStatus() !== 'ready' || late) c.flagHold = Date.now() + RESYNC_MS;
    if (Date.now() < c.flagHold) return again(1000);
  }
  c.session.flag(side); // onSessionChange가 상대에게 알린다
}

function onSessionChange(session) {
  const c = current;
  if (!c || c.session !== session) return;
  const h = session.history;
  if (h.length === c.known + 1 && !c.remote && h[h.length - 1].color === session.myColor) {
    sendTo(c.opponent.userId, 'move', {
      gameId: session.id,
      ply: h.length - 1,
      lan: h[h.length - 1].lan,
      ...(session.clock ? { clk: session.clock.remaining(session.myColor) } : {}),
    });
  }
  c.flagHold = 0;
  if (session.termination === 'timeout' && !c.remote) sendEnd(c);
  watchClock(c);
  // 수가 바뀌면 걸려 있던 무승부 제안·무르기 요청은 없던 일이 된다
  if (h.length !== c.known) clearDraws(c);
  c.known = h.length;
  if (session.status === 'finished') {
    setBusy(false);
    clearDraws(c);
  }
  persist(c);
  notify();
}

/** 걸려 있는 무승부 제안·무르기 요청을 모두 거둔다(수가 바뀌었거나 상대가 나갔을 때) */
function clearDraws(c) {
  c.drawOut = false;
  c.tbOut = null;
  const d = c.drawIn;
  const t = c.tbIn;
  c.drawIn = null;
  c.tbIn = null;
  d?.close('withdrawn');
  t?.close('withdrawn');
}

function persist(c) {
  clearTimeout(c.chatSave); // 채팅도 함께 저장된다
  c.chatSave = null;
  if (c.discarded) return;
  c.record = { ...recordFromSession(c.session, c.record), chat: c.chat, takebacks: c.tb };
  const snapshot = c.record;
  c.saveChain = c.saveChain
    // 한 수도 없이 끝난 게임(신청 직후 취소 등)은 남기지 않는다
    .then(() => (snapshot.status === 'finished' && snapshot.evals.length === 1 ? deleteGame(snapshot.id) : saveGame(snapshot)))
    .catch((err) => {
      console.error('저장 실패', err);
      showToast('온라인 대국을 저장하지 못했어요.');
    });
}

/** 상대가 보낸 수를 둔다(보내지 않게 표시) */
function applyRemote(fn) {
  current.remote = true;
  try {
    return fn();
  } finally {
    current.remote = false;
  }
}

/**
 * 게임 화면이 부른다. 진행 중인 온라인 게임이면 공유하는 세션을, 끝난 게임이면 따로 만든 세션을 돌려준다.
 * @returns {GameSession}
 */
export function attach(record) {
  if (current?.session.id === record.id) return current.session;
  if (record.status === 'ongoing') return adopt(record);
  return sessionFromRecord(record);
}

/** 이 게임의 상대가 지금 접속해 있는지 */
export function opponentConnected(id) {
  return current?.session.id === id && isOnline(current.opponent?.userId);
}

export function drawOffered(id) {
  return current?.session.id === id && current.drawOut;
}

/** 지금 무승부를 제안할 수 있는지(진행 중, 상대 접속, 기다리는 중 아님, 이 국면에서 거절당하지 않음) */
export function canOfferDraw(id) {
  const c = current;
  return Boolean(
    c && c.session.id === id && c.session.status === 'ongoing' && !c.drawOut && isOnline(c.opponent?.userId) && c.drawDeniedAt !== c.session.history.length,
  );
}

function sendEnd(c, extra = {}) {
  const s = c.session;
  sendTo(c.opponent?.userId, 'end', { gameId: s.id, termination: s.termination, result: s.result, ...extra });
}

/** 게임 화면의 '나가기': 기권하고 나간다. 상대에게는 '상대가 나갔습니다'로 보인다 */
export function leave() {
  const c = current;
  if (!c || c.session.status !== 'ongoing') return;
  c.session.resign(c.session.myColor);
  sendEnd(c, { left: true });
}

/** 상대가 '나가기'로 나가서 끝난 게임인지 */
export function opponentLeft(id) {
  return current?.session.id === id && Boolean(current.oppLeft);
}

/** 내 기권 */
export function resign() {
  const c = current;
  if (!c || c.session.status !== 'ongoing') return;
  c.session.resign(c.session.myColor);
  sendEnd(c);
}

/** 상대의 연결이 끊겼다: 시간을 재고, 승리로 끝낼 수 있게 되면 화면을 다시 그린다 */
function markOffline(c) {
  c.offlineSince ??= Date.now();
  clearTimeout(c.claimTimer);
  c.claimTimer = setTimeout(notify, Math.max(0, c.offlineSince + CLAIM_AFTER_MS - Date.now()) + 50);
}

/** 기보가 상대와 갈라져 맞출 수 없는지(결과 없이 중단할 수 있다) */
export function hasConflict(id) {
  return current?.session.id === id && current.conflict;
}

/** 상대의 연결이 끊긴 지 CLAIM_AFTER_MS가 지나 승리로 끝낼 수 있는지 */
export function canClaimWin(id) {
  const c = current;
  return Boolean(
    c &&
      c.session.id === id &&
      c.session.status === 'ongoing' &&
      !isOnline(c.opponent?.userId) &&
      c.offlineSince !== null &&
      Date.now() - c.offlineSince >= CLAIM_AFTER_MS,
  );
}

/** 상대가 돌아오지 않는다: 내 승리로 끝낸다(사유 '연결 끊김'). 상대는 다시 들어오면 결과를 받는다 */
export function claimWin() {
  const c = current;
  if (!c || !canClaimWin(c.session.id)) return;
  c.session.endExternally({ termination: 'left', result: c.session.myColor === 'white' ? '1-0' : '0-1' });
  sendEnd(c);
}

/** 상대가 나가서 돌아오지 않을 때, 또는 기보가 갈라졌을 때: 결과 없이 끝낸다 */
export function abandon() {
  const c = current;
  if (!c || c.session.status !== 'ongoing') return;
  c.session.abandon();
  sendEnd(c);
}

export function offerDraw() {
  const c = current;
  if (!c || !canOfferDraw(c.session.id)) return;
  c.drawOut = true;
  sendTo(c.opponent.userId, 'draw', { gameId: c.session.id });
  showToast(`${oppName(c)}님에게 무승부를 제안했어요.`);
  notify();
}

// ----- 무르기 요청 -----
// 내 마지막 수까지 되돌린다. 상대가 이미 응수했으면 그 수와 함께 두 수. 상대가 수락해야 둘 다 되돌린다.

const myTakebackPlies = (s) => takebackPlies(s.history, s.myColor);

/** 지금 무르기를 요청할 수 있는지(진행 중, 상대 접속, 내가 둔 수가 있고, 요청을 기다리는 중이 아님) */
export function canRequestTakeback(id) {
  const c = current;
  return Boolean(
    c &&
      c.session.id === id &&
      c.session.status === 'ongoing' &&
      !c.tbOut &&
      isOnline(c.opponent?.userId) &&
      myTakebackPlies(c.session) > 0 &&
      c.tbDeniedAt !== c.session.history.length,
  );
}

export function takebackRequested(id) {
  return current?.session.id === id && Boolean(current.tbOut);
}

export function requestTakeback() {
  const c = current;
  if (!c || !canRequestTakeback(c.session.id)) return;
  const len = c.session.history.length;
  const plies = myTakebackPlies(c.session);
  c.tbOut = { len, plies };
  sendTo(c.opponent.userId, 'tb', { gameId: c.session.id, len, plies });
  showToast(`${oppName(c)}님에게 무르기를 요청했어요.`);
  notify();
}

async function onTakeback(data, from) {
  if (!mine(data, from)) return;
  const c = current;
  const s = c.session;
  const len = s.history.length;
  // 요청한 사람과 같은 국면이고, 되돌릴 첫 수가 그 사람의 수여야 한다
  if (s.status !== 'ongoing' || c.tbIn || c.tbDeclinedAt === len || !validTakeback(s.history, s.myColor, data)) {
    sendTo(from, 'tb-re', { gameId: s.id, len: data.len, accept: false });
    return;
  }
  const modal = challengeModal({
    title: `${oppName(c)}님이 무르기를 요청했어요`,
    message: data.plies === 2 ? '수락하면 내 마지막 수와 상대의 마지막 수가 함께 되돌아가요.' : '수락하면 상대의 마지막 수가 되돌아가요.',
    avatar: c.opponent?.avatar,
    actions: [
      { text: '거절', value: false },
      { text: '수락', value: true, primary: true },
    ],
  });
  const mineDialog = { close: modal.close };
  c.tbIn = mineDialog;
  const answer = await modal.promise;
  if (answer === 'withdrawn') return; // 수가 바뀌었거나 상대가 나갔다: 답하지 않는다
  if (c.tbIn === mineDialog) c.tbIn = null;
  const ok = answer === true && current === c && s.status === 'ongoing' && s.history.length === len;
  if (!ok && s.history.length === len) c.tbDeclinedAt = len;
  if (ok) c.tb += 1; // 수보다 먼저 올린다: 수가 바뀌면 바로 저장된다
  sendTo(from, 'tb-re', { gameId: s.id, len, tb: c.tb, accept: ok });
  if (ok) applyRemote(() => s.takeBack(data.plies));
}

function onTakebackReply(data, from) {
  if (!mine(data, from)) return;
  const c = current;
  const out = c.tbOut;
  if (!out || data.len !== out.len) return; // 그사이 수가 바뀌어 이미 거둔 요청
  c.tbOut = null;
  if (data.accept && c.session.status === 'ongoing' && c.session.history.length === out.len) {
    c.tb = Math.max(c.tb + 1, Number.isInteger(data.tb) ? data.tb : 0);
    applyRemote(() => c.session.takeBack(out.plies));
    showToast(`${oppName(c)}님이 무르기를 받아 줬어요.`);
  } else if (!data.accept) {
    c.tbDeniedAt = out.len;
    showToast(`${oppName(c)}님이 무르기를 거절했어요.`);
  }
  notify();
}

/**
 * 새 게임을 시작하며 진행 중인 온라인 게임을 기권으로 끝낸다(game-start.js).
 * @returns 저장할 기록
 */
export async function resignForNewGame(record) {
  const s = current?.session.id === record.id ? current.session : sessionFromRecord(record);
  const c = current?.session === s ? current : null;
  const noMoves = s.history.length === 0;
  if (noMoves) s.abandon(); // 한 수도 없으면 기록을 남기지 않고 취소로 알린다
  else s.resign(s.myColor);
  sendTo(record.opponent?.userId, 'end', { gameId: s.id, termination: s.termination, result: s.result });
  if (c) {
    if (noMoves) c.discarded = true;
    await c.saveChain;
    release();
    setBusy(false);
  }
  if (noMoves) await deleteGame(s.id);
  else await saveGame(recordFromSession(s, c?.record ?? record));
}

function sendSync(reply) {
  const s = current.session;
  const end = s.status === 'finished' ? { termination: s.termination, result: s.result } : null;
  sendTo(current.opponent.userId, 'sync', { gameId: s.id, moves: s.history.map((m) => m.lan), tb: current.tb, ...(s.clock ? { clock: s.clock.toJSON() } : {}), end, reply });
}

// ----- 받은 메시지 -----

function mine(data, from) {
  return current && data.gameId === current.session.id && from === current.opponent?.userId;
}

function onMove(data, from) {
  if (!mine(data, from)) return;
  const s = current.session;
  const len = s.history.length;
  if (data.ply > len) return sendTo(from, 'sync-req', { gameId: s.id }); // 중간 수를 놓쳤다
  if (data.ply !== len || s.turn === s.myColor || s.status !== 'ongoing') return;
  const m = parseLan(data.lan);
  if (!m || !applyRemote(() => s.move(m.from, m.to, m.promotion, { remote: true, left: data.clk }))) return sendSync(false);
  if (!viewing(s.id)) showToast(`${oppName()}님이 수를 뒀어요.`);
}

function onEnd(data, from) {
  if (!mine(data, from)) return;
  const s = current.session;
  if (s.status !== 'ongoing') return;
  // 상대가 '나가기'로 나갔다: 게임 화면은 '상대가 나갔습니다'를 띄운다(opponentLeft)
  if (data.left) current.oppLeft = true;
  applyRemote(() => s.endExternally({ termination: data.termination, result: data.result }));
  if (data.left && viewing(s.id)) return;
  if (data.left) showToast(`${oppName()}님이 나갔어요. 기권승했어요.`);
  else if (data.termination === 'timeout') {
    if (!viewing(s.id)) showToast(`${oppName()}님과의 대국이 시간 초과로 끝났어요.`); // 보고 있으면 결과 창이 알려 준다
  } else if (data.termination === 'left') showToast(`연결이 끊긴 사이 ${oppName()}님이 승리로 끝냈어요.`);
  else showToast(`${oppName()}님이 ${data.termination === 'resign' ? '기권했어요' : '대국을 중단했어요'}.`);
}

async function onDraw(data, from) {
  if (!mine(data, from)) return;
  const c = current;
  const s = c.session;
  if (s.status !== 'ongoing' || c.drawIn) return;
  const len = s.history.length;
  if (c.drawDeclinedAt === len) return sendTo(from, 'draw-re', { gameId: s.id, accept: false }); // 이 국면에서 이미 거절했다
  const fen = s.fen;
  const modal = challengeModal({
    title: `${oppName(c)}님이 무승부를 제안했어요`,
    message: '수락하면 무승부로 끝나요.',
    avatar: c.opponent?.avatar,
    actions: [
      { text: '거절', value: false },
      { text: '수락', value: true, primary: true },
    ],
  });
  const mineDialog = { close: modal.close };
  c.drawIn = mineDialog;
  const answer = await modal.promise;
  if (answer === 'withdrawn') return; // 수가 바뀌었거나 상대가 나갔다: 답하지 않는다
  if (c.drawIn === mineDialog) c.drawIn = null;
  const ok = answer === true && current === c && s.status === 'ongoing' && s.fen === fen;
  if (!ok && s.history.length === len) c.drawDeclinedAt = len;
  sendTo(from, 'draw-re', { gameId: s.id, accept: ok });
  if (ok) applyRemote(() => s.agreeDraw());
}

function onDrawReply(data, from) {
  if (!mine(data, from)) return;
  const c = current;
  c.drawOut = false;
  if (data.accept) {
    if (c.session.status === 'ongoing') applyRemote(() => c.session.agreeDraw());
  } else {
    c.drawDeniedAt = c.session.history.length;
    showToast(`${oppName(c)}님이 무승부를 거절했어요.`);
  }
  notify();
}

async function onSync(data, from) {
  if (!current || current.session.id !== data.gameId) {
    // 이미 끝낸 게임이면 결과를 알려 준다
    if (data.reply) return;
    const r = await getGame(data.gameId).catch(() => null);
    if (r && r.mode === 'online' && r.opponent?.userId === from && r.status === 'finished') {
      sendTo(from, 'sync', {
        gameId: r.id,
        moves: sessionFromRecord(r).history.map((m) => m.lan),
        end: { termination: r.termination, result: r.result },
        reply: true,
      });
    }
    return;
  }
  if (!mine(data, from) || !Array.isArray(data.moves)) return;
  const c = current;
  const s = c.session;
  const local = s.history.map((m) => m.lan);
  const remoteTb = Number.isInteger(data.tb) ? data.tb : 0;
  const plan = planSync(local, data.moves, c.tb, remoteTb);
  if (!plan) {
    // 맞출 수 없게 갈라졌다: 조용히 멈추지 않고 알린 뒤 결과 없이 끝낼 수 있게 한다
    console.warn('온라인 대국의 수가 서로 달라요', local, data.moves);
    if (!c.conflict && s.status === 'ongoing') {
      c.conflict = true;
      showToast('대국 기록이 상대와 달라졌어요. 결과 없이 중단할 수 있어요.');
      notify();
    }
    return;
  }
  const tookBack = plan.tb > c.tb && s.status === 'ongoing';
  if (tookBack) c.tb = plan.tb; // 수를 되돌리기 전에: 되돌리면 바로 저장된다
  if (plan.keep < local.length && s.status === 'ongoing') {
    // 상대가 받아 준 무르기를 놓쳤다(연결이 끊겼다): 그 국면으로 되돌린다
    applyRemote(() => s.takeBack(local.length - plan.keep));
    showToast(`${oppName(c)}님이 무르기를 받아 줬어요.`);
  }
  if (plan.add.length && s.status === 'ongoing') {
    applyRemote(() => {
      for (const lan of plan.add) {
        const m = parseLan(lan);
        if (!m || !s.move(m.from, m.to, m.promotion, { remote: true })) break;
      }
    });
  }
  // 상대가 더 최근 국면을 알고 있었으면 시계도 상대 것에 맞춘다
  if ((plan.add.length || tookBack) && s.clock && s.status === 'ongoing') {
    s.clock.adopt(data.clock);
    watchClock(c);
    if (!tookBack) persist(c);
  }
  if (tookBack) {
    persist(c);
    notify();
  }
  const sameNow = s.history.length === data.moves.length;
  if (data.end && sameNow && s.status === 'ongoing') {
    applyRemote(() => s.endExternally(data.end));
  }
  const iKnowMore = plan.iKnowMore || (s.status === 'finished' && !data.end);
  if (iKnowMore && !data.reply) sendSync(true);
}

function onUserJoin(_, userId) {
  if (current && current.opponent?.userId === userId) {
    current.offlineSince = null;
    clearTimeout(current.claimTimer);
    if (current.session.status === 'ongoing') {
      sendSync(false);
      if (viewing(current.session.id)) showToast(`${oppName()}님이 다시 연결됐어요.`);
    }
    notify();
  }
}

function onUserLeave(_, userId) {
  if (current && current.opponent?.userId === userId) {
    clearDraws(current); // 답을 받을 수 없으니 제안을 거둔다
    if (current.session.status === 'ongoing') markOffline(current);
    if (current.session.status === 'ongoing' && viewing(current.session.id)) {
      showToast(`${oppName()}님의 연결이 끊겼어요.`);
    }
    notify();
  }
}

// ----- 채팅 -----

/** 이 게임의 채팅 메시지 [{ mine, text, at }] */
export function getChat(id) {
  return current?.session.id === id ? current.chat : null;
}

/** 이 게임에서 지금 채팅할 수 있는지(상대가 접속해 있고, 다음 게임을 시작하기 전) */
export function canChat(id) {
  return opponentConnected(id);
}

const CHAT_SAVE_MS = 1500;

/** 채팅은 메시지마다 게임 기록 전체를 저장하지 않고, 잠깐 모았다가 한 번에(수를 두면 그때 같이) 저장한다 */
function addChat(c, msg) {
  c.chat = [...c.chat, msg].slice(-CHAT_KEEP);
  c.chatSave ??= setTimeout(() => persist(c), CHAT_SAVE_MS);
  notify();
}

/** @returns 보냈으면 true */
export function sendChat(id, text) {
  const c = current;
  const t = cleanChat(text);
  if (!t || !c || c.session.id !== id || !canChat(id)) return false;
  sendTo(c.opponent.userId, 'chat', { gameId: id, text: t });
  addChat(c, { mine: true, text: t, at: Date.now() });
  return true;
}


function onChat(data, from) {
  if (!mine(data, from)) return;
  const t = cleanChat(data.text);
  if (!t) return;
  addChat(current, { mine: false, text: t, at: Date.now() });
  if (!viewing(current.session.id)) showToast(`${oppName()}: ${t}`);
}

// ----- 창 -----

function challengeModal({ title, message, avatar, actions }) {
  let close;
  const promise = openModal(
    (box, c) => {
      close = c;
      box.classList.add('challenge-modal');
      const pic = document.createElement('div');
      pic.className = 'challenge-portrait';
      pic.innerHTML = avatarPortrait(avatar);
      const h = document.createElement('h2');
      h.textContent = title;
      const p = document.createElement('p');
      p.textContent = message;
      const row = document.createElement('div');
      row.className = 'modal-actions';
      for (const a of actions) {
        const b = button(a.text, a.primary ? 'btn btn-primary' : 'btn', () => c(a.value));
        if (a.primary) b.dataset.autofocus = '';
        row.append(b);
      }
      box.append(pic, h, p, row);
    },
    { dismissValue: false },
  );
  return { promise, close: (v) => close(v) };
}

/** 지금 대국 중인 온라인 게임이 있는지 */
export function inOnlineGame() {
  return Boolean(current && current.session.status === 'ongoing');
}

// ----- 대국 시작(방에서) -----

/**
 * 방(rooms.js)에서 시작한 대국을 만들어 저장하고 게임 화면으로 간다.
 * 방장은 id 없이 불러 새 id를 받고, 손님은 방장이 보낸 id·만든 시각으로 부른다.
 * @returns {Promise<GameSession>}
 */
export async function beginOnlineGame({ id, myColor, opponent, createdAt, time = null }) {
  const at = createdAt && !Number.isNaN(Date.parse(createdAt)) ? createdAt : undefined;
  const session = new GameSession({ id, mode: 'online', myColor, opponent, createdAt: at, time });
  const record = await saveGame(recordFromSession(session));
  adopt(record);
  navigate(`#/game/${session.id}`);
  return session;
}

/** 앱을 열 때 한 번. 진행 중인 온라인 게임이 있으면 불러온다 */
export function startOnline() {
  onMessage('move', onMove);
  onMessage('end', onEnd);
  onMessage('draw', onDraw);
  onMessage('draw-re', onDrawReply);
  onMessage('tb', onTakeback);
  onMessage('tb-re', onTakebackReply);
  onMessage('chat', onChat);
  onMessage('sync', onSync);
  onMessage('sync-req', (data, from) => {
    if (mine(data, from)) sendSync(true);
  });
  onMessage('user-join', onUserJoin);
  // 탭을 닫거나 다른 페이지로 가기 전에 미뤄 둔 채팅을 저장한다
  window.addEventListener('pagehide', () => {
    if (current?.chatSave) persist(current);
  });
  onMessage('user-leave', onUserLeave);

  getOngoingGame()
    .then((r) => {
      if (r?.mode === 'online' && !current) adopt(r);
    })
    .catch(() => {});
}
