import { GameSession } from '../core/game-session.js';
import { recordFromSession, sessionFromRecord } from '../core/record.js';
import { saveGame, getGame, deleteGame, getOngoingGame } from '../storage/games-repo.js';
import { navigate } from '../router.js';
import { closeOngoingGame } from '../game-start.js';
import { openModal, button } from '../ui/dialog.js';
import { showToast } from '../ui/toast.js';
import { avatarPortrait } from '../ui/portrait.js';
import { onMessage, sendTo, setBusy, isOnline, findPerson, publicName } from './lobby.js';
import { compareMoves, parseLan, cleanChat, CHAT_MAX } from './sync.js';

/**
 * 온라인 대국. 진행 중인 온라인 게임 하나(current)를 화면과 상관없이 여기서 들고 있는다.
 * 게임 화면은 attach()로 같은 GameSession을 받아 그리기만 하고, 수 보내기·받기·저장은 여기서 한다.
 *
 * 메시지(t):
 *  ch {cid}                      대국 신청
 *  ch-re {cid, accept, gameId, color, createdAt}   신청에 대한 답(color는 신청한 쪽의 색)
 *  ch-cancel {cid, gameId?}      신청 취소(수락이 늦게 도착했으면 gameId도)
 *  move {gameId, ply, lan}       한 수. ply는 이 수의 순번(0부터)
 *  end {gameId, termination, result}   기권·중단
 *  draw {gameId} / draw-re {gameId, accept}   무승부 제안과 답
 *  sync {gameId, moves, end, reply}    다시 만났을 때 서로의 수 목록을 맞춘다
 *  chat {gameId, text}           대국 중 채팅(끝난 뒤에도 다음 게임 전까지 가능)
 */
const CHALLENGE_TIMEOUT_MS = 30000;
export { CHAT_MAX };
const CHAT_KEEP = 300; // 게임마다 남기는 메시지 수

let current = null; // { session, record, opponent, saveChain, known, remote, discarded, drawOut, drawIn, chat, off }
const listeners = new Set();
let outgoing = null; // { cid, userId, close, timer }
let incoming = null; // { cid, from, close, timer, cancelled }

const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
const other = (c) => (c === 'white' ? 'black' : 'white');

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
    chat: Array.isArray(record.chat) ? record.chat : [],
    off: null,
  };
  current.off = session.on(onSessionChange);
  setBusy(session.status === 'ongoing');
  if (session.status === 'ongoing' && isOnline(current.opponent?.userId)) sendSync(false);
  notify();
  return session;
}

function onSessionChange(session) {
  const c = current;
  if (!c || c.session !== session) return;
  const h = session.history;
  if (h.length === c.known + 1 && !c.remote && h[h.length - 1].color === session.myColor) {
    sendTo(c.opponent.userId, 'move', { gameId: session.id, ply: h.length - 1, lan: h[h.length - 1].lan });
  }
  // 수가 바뀌면 걸려 있던 무승부 제안은 없던 일이 된다
  if (h.length !== c.known) clearDraws(c);
  c.known = h.length;
  if (session.status === 'finished') {
    setBusy(false);
    clearDraws(c);
  }
  persist(c);
  notify();
}

function clearDraws(c) {
  c.drawOut = false;
  const d = c.drawIn;
  c.drawIn = null;
  d?.close('withdrawn');
}

function persist(c) {
  if (c.discarded) return;
  c.record = { ...recordFromSession(c.session, c.record), chat: c.chat };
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

function sendEnd(c) {
  const s = c.session;
  sendTo(c.opponent?.userId, 'end', { gameId: s.id, termination: s.termination, result: s.result });
}

/** 내 기권 */
export function resign() {
  const c = current;
  if (!c || c.session.status !== 'ongoing') return;
  c.session.resign(c.session.myColor);
  sendEnd(c);
}

/** 상대가 나가서 돌아오지 않을 때: 결과 없이 끝낸다 */
export function abandon() {
  const c = current;
  if (!c || c.session.status !== 'ongoing') return;
  c.session.abandon();
  sendEnd(c);
}

export function offerDraw() {
  const c = current;
  if (!c || c.session.status !== 'ongoing' || c.drawOut) return;
  c.drawOut = true;
  sendTo(c.opponent.userId, 'draw', { gameId: c.session.id });
  showToast(`${oppName(c)}님에게 무승부를 제안했어요.`);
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
  sendTo(current.opponent.userId, 'sync', { gameId: s.id, moves: s.history.map((m) => m.lan), end, reply });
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
  if (!m || !applyRemote(() => s.move(m.from, m.to, m.promotion))) return sendSync(false);
  if (!viewing(s.id)) showToast(`${oppName()}님이 수를 뒀어요.`);
}

function onEnd(data, from) {
  if (!mine(data, from)) return;
  const s = current.session;
  if (s.status !== 'ongoing') return;
  applyRemote(() => s.endExternally({ termination: data.termination, result: data.result }));
  const what = data.termination === 'resign' ? '기권했어요' : '대국을 중단했어요';
  showToast(`${oppName()}님이 ${what}.`);
}

async function onDraw(data, from) {
  if (!mine(data, from)) return;
  const c = current;
  const s = c.session;
  if (s.status !== 'ongoing' || c.drawIn) return;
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
  const s = current.session;
  const local = s.history.map((m) => m.lan);
  const cmp = compareMoves(local, data.moves);
  if (cmp === 'conflict') {
    console.warn('온라인 대국의 수가 서로 달라요', local, data.moves);
    return;
  }
  if (cmp === 'remote-ahead') {
    applyRemote(() => {
      for (const lan of data.moves.slice(local.length)) {
        const m = parseLan(lan);
        if (!m || !s.move(m.from, m.to, m.promotion)) break;
      }
    });
  }
  const sameNow = s.history.length === data.moves.length;
  if (data.end && sameNow && s.status === 'ongoing') {
    applyRemote(() => s.endExternally(data.end));
  }
  const iKnowMore = cmp === 'local-ahead' || (s.status === 'finished' && !data.end);
  if (iKnowMore && !data.reply) sendSync(true);
}

function onUserJoin(_, userId) {
  if (current && current.opponent?.userId === userId) {
    if (current.session.status === 'ongoing') {
      sendSync(false);
      if (viewing(current.session.id)) showToast(`${oppName()}님이 다시 연결됐어요.`);
    }
    notify();
  }
}

function onUserLeave(_, userId) {
  if (incoming?.from === userId) closeIncoming('left');
  if (outgoing?.userId === userId) {
    closeOutgoing();
    showToast('상대가 나갔어요.');
  }
  if (current && current.opponent?.userId === userId) {
    clearDraws(current); // 답을 받을 수 없으니 제안을 거둔다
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

function addChat(c, msg) {
  c.chat = [...c.chat, msg].slice(-CHAT_KEEP);
  persist(c);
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

// ----- 대국 신청 -----

function personInfo(userId) {
  const p = findPerson(userId);
  return { userId, nickname: p?.nickname ?? publicName('', userId), avatar: p?.avatar ?? { type: 'logo' } };
}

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

/** 접속자 목록에서 '대국 신청' */
export async function challenge(userId) {
  if (outgoing || incoming) return;
  if (inOnlineGame()) {
    showToast('진행 중인 온라인 대국이 있어요.');
    return;
  }
  const opp = personInfo(userId);
  if (findPerson(userId)?.busy) {
    showToast(`${opp.nickname}님은 대국 중이에요.`);
    return;
  }
  if (!(await closeOngoingGame())) return;
  if (!isOnline(userId)) {
    showToast('상대가 나갔어요.');
    return;
  }

  const cid = newId();
  const modal = challengeModal({
    title: `${opp.nickname}님에게 대국을 신청했어요`,
    message: '상대의 답을 기다리는 중이에요…',
    avatar: opp.avatar,
    actions: [{ text: '취소', value: false }],
  });
  outgoing = { cid, userId, close: modal.close, timer: null };
  outgoing.timer = setTimeout(() => {
    if (outgoing?.cid !== cid) return;
    sendTo(userId, 'ch-cancel', { cid });
    closeOutgoing();
    showToast(`${opp.nickname}님이 답하지 않았어요.`);
  }, CHALLENGE_TIMEOUT_MS);
  sendTo(userId, 'ch', { cid });

  const result = await modal.promise;
  if (result === false && outgoing?.cid === cid) {
    // 내가 취소했다
    sendTo(userId, 'ch-cancel', { cid });
    closeOutgoing();
  }
}

function closeOutgoing() {
  if (!outgoing) return;
  const o = outgoing;
  outgoing = null;
  clearTimeout(o.timer);
  o.close('closed');
}

function closeIncoming(reason) {
  if (!incoming) return;
  const i = incoming;
  incoming = null;
  i.cancelled = true;
  clearTimeout(i.timer);
  i.close(reason);
}

async function onChallenge(data, from) {
  if (typeof data.cid !== 'string') return;
  if (incoming || outgoing || inOnlineGame()) {
    sendTo(from, 'ch-re', { cid: data.cid, accept: false, busy: true });
    return;
  }
  const opp = personInfo(from);
  const modal = challengeModal({
    title: `${opp.nickname}님이 대국을 신청했어요`,
    message: '색은 무작위로 정해져요.',
    avatar: opp.avatar,
    actions: [
      { text: '거절', value: false },
      { text: '수락', value: true, primary: true },
    ],
  });
  const me = { cid: data.cid, from, close: modal.close, timer: null, cancelled: false };
  incoming = me;
  me.timer = setTimeout(() => closeIncoming('timeout'), CHALLENGE_TIMEOUT_MS);

  const answer = await modal.promise;
  if (me.cancelled) {
    if (answer === 'cancelled') showToast(`${opp.nickname}님이 신청을 취소했어요.`);
    return;
  }
  incoming = null;
  clearTimeout(me.timer);
  if (answer !== true) {
    sendTo(from, 'ch-re', { cid: data.cid, accept: false });
    return;
  }
  // 수락: 진행 중인 게임을 정리하고 게임을 만든다
  const ok = (await closeOngoingGame()) && !me.cancelled && isOnline(from);
  if (!ok) {
    sendTo(from, 'ch-re', { cid: data.cid, accept: false });
    if (me.cancelled || !isOnline(from)) showToast(`${opp.nickname}님이 신청을 취소했어요.`);
    return;
  }
  const myColor = Math.random() < 0.5 ? 'white' : 'black';
  const session = new GameSession({ mode: 'online', myColor, opponent: opp });
  await saveGame(recordFromSession(session));
  sendTo(from, 'ch-re', { cid: data.cid, accept: true, gameId: session.id, color: other(myColor), createdAt: session.createdAt });
  adopt(recordFromSession(session));
  navigate(`#/game/${session.id}`);
}

async function onChallengeReply(data, from) {
  if (!outgoing || outgoing.cid !== data.cid || outgoing.userId !== from) {
    // 이미 취소한 신청을 상대가 수락했다: 만든 게임을 지우게 알린다
    if (data.accept && data.gameId) sendTo(from, 'ch-cancel', { cid: data.cid, gameId: data.gameId });
    return;
  }
  const opp = personInfo(from);
  closeOutgoing();
  if (!data.accept) {
    showToast(data.busy ? `${opp.nickname}님은 지금 신청을 받을 수 없어요.` : `${opp.nickname}님이 거절했어요.`);
    return;
  }
  if (typeof data.gameId !== 'string' || (data.color !== 'white' && data.color !== 'black')) return;
  const createdAt = Number.isNaN(Date.parse(data.createdAt)) ? undefined : data.createdAt;
  const session = new GameSession({ id: data.gameId, mode: 'online', myColor: data.color, opponent: opp, createdAt });
  const record = await saveGame(recordFromSession(session));
  adopt(record);
  navigate(`#/game/${session.id}`);
}

async function onChallengeCancel(data, from) {
  if (incoming && incoming.cid === data.cid && incoming.from === from) closeIncoming('cancelled');
  // 수락해서 만든 게임을 상대가 이미 취소했다
  if (data.gameId && current && current.session.id === data.gameId && current.opponent?.userId === from) {
    const c = current;
    if (c.session.history.length > 0) return;
    c.discarded = true;
    release();
    setBusy(false);
    await c.saveChain;
    await deleteGame(c.session.id).catch(() => {});
    showToast(`${c.opponent.nickname}님이 신청을 취소했어요.`);
    if (viewing(c.session.id)) navigate('#/');
  }
}

/** 앱을 열 때 한 번. 진행 중인 온라인 게임이 있으면 불러온다 */
export function startOnline() {
  onMessage('ch', onChallenge);
  onMessage('ch-re', onChallengeReply);
  onMessage('ch-cancel', onChallengeCancel);
  onMessage('move', onMove);
  onMessage('end', onEnd);
  onMessage('draw', onDraw);
  onMessage('draw-re', onDrawReply);
  onMessage('chat', onChat);
  onMessage('sync', onSync);
  onMessage('sync-req', (data, from) => {
    if (mine(data, from)) sendSync(true);
  });
  onMessage('user-join', onUserJoin);
  onMessage('user-leave', onUserLeave);

  getOngoingGame()
    .then((r) => {
      if (r?.mode === 'online' && !current) adopt(r);
    })
    .catch(() => {});
}
