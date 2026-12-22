import { onMessage, sendTo, setRoomInfo, getSelfId, getPeople, onPeopleChange, findPerson, isOnline, publicName } from './lobby.js';
import { beginOnlineGame } from './online-game.js';
import { closeOngoingGame } from '../game-start.js';
import { getProfile } from '../profile.js';
import { navigate } from '../router.js';
import { cleanTime } from '../core/time-control.js';
import { getPref, setPref } from '../prefs.js';
import { showToast } from '../ui/toast.js';

const inRoomScreen = (id) => location.hash === `#/online/${id}`;
/** 방 화면이 아닐 때 알림에 '방으로' 버튼을 붙인다(방장·손님 모두 다른 화면에 가도 방은 열려 있다) */
function roomToast(text) {
  if (!room || inRoomScreen(room.id)) return showToast(text);
  const id = room.id;
  showToast(text, { action: { text: '방으로', onClick: () => navigate(`#/online/${id}`) } });
}

/**
 * 온라인 대국 방. 서버가 없으니 방은 방장 브라우저에만 있고, 방장의 접속 상태(presence.room)로 목록에 보인다.
 * 방장이 색과 시간을 정하고, 손님이 들어오면 '시작'으로 대국을 연다. 시작하면 방은 닫힌다.
 * 방 화면을 떠나도 방은 열려 있다('방 닫기'·'방 나가기'로만 나간다). 봇·코치·로컬 게임을 새로 시작하면 나간다.
 *
 * 메시지(t):
 *  rm-join {roomId}                         손님 → 방장: 들어가고 싶어요
 *  rm-deny {roomId, reason}                 방장 → 손님: 못 들어와요('full' | 'gone')
 *  rm-state {roomId, title, hostColor, time}      방장 → 손님: 들어왔어요 / 설정이 바뀌었어요
 *  rm-leave {roomId}                        손님 → 방장: 나갈게요
 *  rm-close {roomId}                        방장 → 손님: 방을 닫았어요
 *  rm-start {roomId, gameId, color, createdAt, time}  방장 → 손님: 대국 시작(color는 손님 색). 답을 받을 때까지 몇 번 다시 보낸다
 *  rm-started {gameId}                      손님 → 방장: 시작 받았어요
 */
const JOIN_TIMEOUT_MS = 8000;
const START_RETRY_MS = 1500;
const START_TRIES = 6; // 처음 한 번 + 다시 5번(약 7.5초)
export const HOST_COLORS = ['white', 'black', 'random'];

/**
 * 지금 있는 방.
 * { id, title, role: 'host'|'guest', hostColor, time: '3+2'|null, host: person, guest: person|null }
 * person = { userId, nickname, avatar }
 */
let room = null;
let pending = null; // { hostId, roomId, timer } 들어가기를 기다리는 중
let starting = null; // 방장: { guestId, gameId, timer } 손님이 시작을 받았다고 답하기를 기다리는 중
let startedGameId = null; // 손님: 마지막으로 받은 시작(다시 온 rm-start에 답만 한다)
// 같은 브라우저의 탭들은 userId가 같아서, 한 사람에게 보낸 메시지가 그 사람의 모든 탭에 간다.
// 그래서 이 탭과 상관없는 방 메시지에는 답하지 않는다(다른 탭이 '없는 방'·'나갈게요'로 답해 입장을 깨지 않게).
// 이 탭이 직접 닫았거나 그만둔 방만 기억해 두고 답한다.
const closedHere = new Set(); // 방장: 이 탭이 닫은 방 → 들어오려 하면 '없어졌어요'
const gaveUpHere = new Set(); // 손님: 이 탭이 기다리다 그만둔 방 → 뒤늦게 받아 주면 '나갈게요'
const listeners = new Set();

const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
const other = (c) => (c === 'white' ? 'black' : 'white');

function notify() {
  for (const fn of listeners) fn(room);
}

/** @returns 해제 함수. 바로 한 번 부른다 */
export function onRoomChange(fn) {
  listeners.add(fn);
  fn(room);
  return () => listeners.delete(fn);
}

export const getRoom = () => room;
export const joiningRoomId = () => pending?.roomId ?? null;

function person(userId) {
  const p = findPerson(userId);
  return { userId, nickname: p?.nickname ?? publicName('', userId), avatar: p?.avatar ?? { type: 'logo' } };
}

function me() {
  const self = getSelfId();
  return { userId: self, nickname: publicName(getProfile().nickname, self), avatar: getProfile().avatar };
}

/** 열린 방 목록(나 말고 다른 사람이 연 방) */
export function listRooms() {
  return getPeople()
    .filter((p) => p.room)
    .map((p) => ({ id: p.room.id, title: p.room.title || `${p.nickname}님의 방`, full: p.room.full, time: p.room.time, host: p }));
}

/** 방 목록이 바뀔 때. @returns 해제 함수 */
export function onRoomsChange(fn) {
  return onPeopleChange(() => fn(listRooms()));
}

/** 내 색 정하기 결과: 방장 기준 색을 '내 색'으로 */
export function myColorIn(r = room) {
  if (!r || r.hostColor === 'random') return 'random';
  return r.role === 'host' ? r.hostColor : other(r.hostColor);
}

function publish() {
  if (room?.role === 'host') setRoomInfo({ id: room.id, title: room.title, full: Boolean(room.guest), time: room.time });
  else setRoomInfo(null);
}

function sendState() {
  if (room?.role !== 'host' || !room.guest) return;
  sendTo(room.guest.userId, 'rm-state', { roomId: room.id, title: room.title, hostColor: room.hostColor, time: room.time });
}

// ----- 방장 -----

/** 방을 만들고 방 화면으로 간다 */
export async function createRoom() {
  if (!getSelfId()) return showToast('아직 연결하는 중이에요.');
  if (room) return navigate(`#/online/${room.id}`);
  if (!(await closeOngoingGame())) return;
  const self = me();
  room = { id: newId(), title: `${self.nickname}님의 방`, role: 'host', hostColor: 'random', time: cleanTime(getPref('timeOnline')), host: self, guest: null };
  publish();
  notify();
  navigate(`#/online/${room.id}`);
}

/** 방장: 내 색 바꾸기('white' | 'black' | 'random') */
export function setHostColor(color) {
  if (room?.role !== 'host' || !HOST_COLORS.includes(color) || room.hostColor === color) return;
  room = { ...room, hostColor: color };
  sendState();
  notify();
}

/** 방장: 시간 바꾸기('3+2', 제한 없으면 null). 다음 방에도 기억한다 */
export function setHostTime(value) {
  const time = cleanTime(value);
  if (room?.role !== 'host' || room.time === time) return;
  room = { ...room, time };
  setPref('timeOnline', time);
  publish(); // 방 목록에도 보인다
  sendState();
  notify();
}

/** 방장: 대국 시작 */
export async function startRoomGame() {
  const r = room;
  if (r?.role !== 'host' || !r.guest) return;
  if (!isOnline(r.guest.userId)) return showToast('상대가 나갔어요.');
  const myColor = r.hostColor === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : r.hostColor;
  const gameId = newId();
  const createdAt = new Date().toISOString();
  closeRoom(false);
  sendStart(r.guest.userId, { roomId: r.id, gameId, color: other(myColor), createdAt, time: r.time });
  await beginOnlineGame({ id: gameId, myColor, opponent: r.guest, createdAt, time: r.time });
}

/** 시작 신호는 놓치면 손님이 방에 갇힌다: 손님이 답할 때까지 몇 번 다시 보낸다 */
function sendStart(guestId, payload) {
  stopStarting();
  let tries = 0;
  const send = () => {
    sendTo(guestId, 'rm-start', payload);
    tries += 1;
    starting.timer = tries < START_TRIES ? setTimeout(send, START_RETRY_MS) : null;
  };
  starting = { guestId, gameId: payload.gameId, timer: null };
  send();
}

function stopStarting() {
  if (starting?.timer) clearTimeout(starting.timer);
  starting = null;
}

function onJoin(data, from) {
  if (room?.role !== 'host' || data.roomId !== room.id) {
    if (closedHere.has(data.roomId)) sendTo(from, 'rm-deny', { roomId: data.roomId, reason: 'gone' });
    return; // 내 다른 탭의 방일 수 있다: 그 탭이 답한다
  }
  if (room.guest && room.guest.userId !== from) return sendTo(from, 'rm-deny', { roomId: room.id, reason: 'full' });
  const fresh = !room.guest;
  room = { ...room, guest: person(from) };
  publish();
  sendState();
  notify();
  if (fresh) roomToast(`${room.guest.nickname}님이 들어왔어요.`);
}

function guestGone(text) {
  if (room?.role !== 'host' || !room.guest) return;
  const name = room.guest.nickname;
  room = { ...room, guest: null };
  publish();
  notify();
  roomToast(`${name}님이 ${text}.`);
}

// ----- 손님 -----

/** 목록에서 '입장' */
export async function joinRoom(hostId, roomId) {
  if (pending || room?.id === roomId) return;
  if (room) leaveRoom();
  if (!(await closeOngoingGame())) return;
  if (!isOnline(hostId)) return showToast('방이 없어졌어요.');
  pending = {
    hostId,
    roomId,
    timer: setTimeout(() => {
      if (pending?.roomId !== roomId) return;
      gaveUpHere.add(roomId);
      pending = null;
      notify();
      showToast('방장이 답하지 않았어요.');
    }, JOIN_TIMEOUT_MS),
  };
  notify();
  sendTo(hostId, 'rm-join', { roomId });
}

function clearPending() {
  if (!pending) return;
  clearTimeout(pending.timer);
  pending = null;
}

function onState(data, from) {
  const joining = pending && pending.roomId === data.roomId && pending.hostId === from;
  const inIt = room?.role === 'guest' && room.id === data.roomId && room.host.userId === from;
  if (!joining && !inIt) {
    // 기다리다 그만둔 방에서 뒤늦게 받아 줬다: 나간다고 알린다. 모르는 방이면 내 다른 탭의 일이니 가만히 둔다
    if (gaveUpHere.has(data.roomId)) sendTo(from, 'rm-leave', { roomId: data.roomId });
    return;
  }
  clearPending();
  const hostColor = HOST_COLORS.includes(data.hostColor) ? data.hostColor : 'random';
  const title = String(data.title ?? '').slice(0, 30);
  room = { id: data.roomId, title, role: 'guest', hostColor, time: cleanTime(data.time), host: room?.host ?? person(from), guest: me() };
  notify();
  if (joining) navigate(`#/online/${room.id}`);
}

function onDeny(data, from) {
  if (!pending || pending.roomId !== data.roomId || pending.hostId !== from) return;
  clearPending();
  notify();
  showToast(data.reason === 'full' ? '방이 꽉 찼어요.' : '방이 없어졌어요.');
}

function hostGone(text) {
  if (room?.role !== 'guest') return;
  room = null;
  notify();
  showToast(text);
  if (location.hash.startsWith('#/online/')) navigate('#/online');
}

async function onStart(data, from) {
  if (data.gameId === startedGameId) return sendTo(from, 'rm-started', { gameId: data.gameId }); // 다시 보낸 시작: 답만
  if (room?.role !== 'guest' || room.id !== data.roomId || room.host.userId !== from) return;
  if ((data.color !== 'white' && data.color !== 'black') || typeof data.gameId !== 'string') return;
  const host = room.host;
  room = null;
  startedGameId = data.gameId;
  sendTo(from, 'rm-started', { gameId: data.gameId });
  notify();
  await beginOnlineGame({ id: data.gameId, myColor: data.color, opponent: host, createdAt: data.createdAt, time: cleanTime(data.time) });
}

// ----- 공통 -----

/** 방에서 나간다(방장이면 방을 닫는다) */
export function leaveRoom() {
  clearPending();
  closeRoom(true);
}

function closeRoom(tell) {
  const r = room;
  if (!r) return notify();
  room = null;
  if (r.role === 'host') closedHere.add(r.id);
  if (tell) {
    if (r.role === 'host' && r.guest) sendTo(r.guest.userId, 'rm-close', { roomId: r.id });
    if (r.role === 'guest') sendTo(r.host.userId, 'rm-leave', { roomId: r.id });
  }
  if (r.role === 'host') setRoomInfo(null);
  notify();
}

/** 앱을 열 때 한 번 */
export function startRooms() {
  onMessage('rm-join', onJoin);
  onMessage('rm-deny', onDeny);
  onMessage('rm-state', onState);
  onMessage('rm-start', onStart);
  onMessage('rm-started', (data, from) => {
    if (starting && starting.guestId === from && starting.gameId === data.gameId) stopStarting();
  });
  onMessage('rm-leave', (data, from) => {
    if (room?.role === 'host' && room.id === data.roomId && room.guest?.userId === from) guestGone('나갔어요');
  });
  onMessage('rm-close', (data, from) => {
    if (room?.role === 'guest' && room.id === data.roomId && room.host.userId === from) hostGone('방장이 방을 닫았어요.');
  });
  onMessage('user-leave', (_, userId) => {
    if (starting?.guestId === userId) stopStarting(); // 다시 오면 대국 동기화가 맞춘다
    if (room?.role === 'host' && room.guest?.userId === userId) guestGone('나갔어요');
    if (room?.role === 'guest' && room.host.userId === userId) hostGone('방장이 나갔어요.');
    if (pending?.hostId === userId) {
      clearPending();
      notify();
      showToast('방이 없어졌어요.');
    }
  });
  // 방장의 닉네임·그림이 바뀌면 반영
  onPeopleChange(() => {
    if (!room) return;
    const id = room.role === 'host' ? room.guest?.userId : room.host.userId;
    const p = id && findPerson(id);
    if (!p) return;
    const fresh = { userId: id, nickname: p.nickname, avatar: p.avatar };
    room = room.role === 'host' ? { ...room, guest: fresh } : { ...room, host: fresh };
    notify();
  });
  // 봇·코치·로컬 게임을 새로 시작하면 방에서 나간다(game-start.js)
  window.addEventListener('game-starting', () => leaveRoom());
  window.addEventListener('online-tab-leaving', () => leaveRoom()); // 다른 탭이 온라인을 이어받는다
  // 내 닉네임이 바뀌면 방의 내 자리와, 방장이면 방 제목도(목록과 손님 화면에)
  window.addEventListener('profile-changed', () => {
    if (!room) return;
    const self = me();
    room = { ...room, [room.role]: self };
    if (room.role === 'host') {
      room = { ...room, title: `${self.nickname}님의 방` };
      publish();
      sendState();
    }
    notify();
  });
}
