import { joinRoom } from 'trystero';
import { getProfile, DEFAULT_PROFILE } from '../profile.js';
import { onlineTabState, onOnlineTabChange } from './online-tab.js';

/**
 * 접속자 목록(로비). 서버 없이 Trystero(공개 Nostr 릴레이로 서로 찾은 뒤 WebRTC로 직접 연결)를 쓴다.
 * - 앱을 연 사람은 모두 같은 방(lobby)에 들어온다
 * - 각자 자기 상태(닉네임·프로필 이미지·대국 중 여부)를 올리고, 지금 연결된 사람만 목록에 보인다
 * - 메시지는 action 하나('m')에 { t: 종류, ...내용 } 형태로 보낸다
 *
 * userId는 브라우저마다 고정이라(같은 브라우저의 탭끼리는 같다) 새로고침해도 같은 사람으로 본다.
 */
const APP_ID = 'archess.chess.kafkathegenuine';
// 개발 서버는 다른 방을 써서 배포된 사이트의 접속자 목록에 섞이지 않게 한다
const ROOM_ID = import.meta.env.DEV ? 'lobby-dev' : 'lobby';
const PHOTO_MAX_CHARS = 40000; // 사진 프로필이 너무 크면 로고로 보낸다
const NICK_MAX = 20;

let room = null;
let presence = null;
let msgAction = null;
let selfId = null;
let status = 'off'; // 'off' | 'connecting' | 'ready' | 'error'. 다른 탭이 온라인을 쓰면 getStatus()는 'elsewhere'
let busy = false;
let roomInfo = null; // 내가 연 방 { id, title, full }. 접속자들의 방 목록에 보인다
let people = [];
const peopleListeners = new Set();
const messageHandlers = new Map(); // t → Set<fn>

/** 다른 사람에게 보이는 이름. 닉네임을 정하지 않았으면(기본 '나') 'Guest-Ne5h' */
export function publicName(nickname, userId) {
  const n = String(nickname ?? '').trim();
  if (n && n !== DEFAULT_PROFILE.nickname) return n.slice(0, NICK_MAX);
  const tag = String(userId ?? '').replace(/[^0-9a-z]/gi, '').slice(0, 4);
  return tag ? `Guest-${tag}` : 'Guest';
}

/** 상대에게 보낼 프로필 이미지: 사진이 크면 로고 */
function publicAvatar(avatar) {
  if (avatar?.type === 'photo') return avatar.dataUrl?.length <= PHOTO_MAX_CHARS ? avatar : { type: 'logo' };
  if (avatar?.type === 'piece') return { type: 'piece', role: String(avatar.role) };
  return { type: 'logo' };
}

function myPresence() {
  const p = getProfile();
  return { nickname: p.nickname, avatar: publicAvatar(p.avatar), busy, room: roomInfo };
}

/** 남이 올린 방 정보 검사 */
function cleanRoom(r) {
  if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !r.id || r.id.length > 64) return null;
  const title = String(r.title ?? '').replace(/\p{Cc}/gu, ' ').trim().slice(0, 30);
  return { id: r.id, title, full: Boolean(r.full) };
}

function validPresence(v) {
  return v && typeof v === 'object' && typeof v.nickname === 'string' && v.nickname.length <= 100;
}

function rebuildPeople() {
  if (!room || !presence) {
    people = [];
  } else {
    const online = room.getUsers();
    const all = presence.getAll();
    people = Object.keys(online)
      .filter((id) => id !== selfId && validPresence(all[id]))
      .map((id) => ({
        userId: id,
        nickname: publicName(all[id].nickname, id),
        avatar: publicAvatar(all[id].avatar),
        busy: Boolean(all[id].busy),
        room: all[id].busy ? null : cleanRoom(all[id].room),
      }))
      .sort((a, b) => a.nickname.localeCompare(b.nickname, 'ko'));
  }
  for (const fn of peopleListeners) fn(people);
}

/** 앱을 열 때 한 번 부른다 */
export function startLobby() {
  if (room) return;
  status = 'connecting';
  try {
    // 개발 중 한 브라우저에서 두 사람을 흉내 낼 때: 주소에 ?newid 를 붙이면 탭마다 다른 사람이 된다
    const testIdentity = import.meta.env.DEV && new URLSearchParams(location.search).has('newid');
    room = joinRoom({ appId: APP_ID, ...(testIdentity ? { identity: 'none' } : {}) }, ROOM_ID);
  } catch (err) {
    console.error('로비에 들어가지 못했어요', err);
    status = 'error';
    rebuildPeople();
    return;
  }
  presence = room.makeUserState('p', null, { maxBytes: 65536, validate: (v) => v === null || validPresence(v) });
  msgAction = room.makeAction('m');

  presence.onChange(rebuildPeople);
  room.onUserJoin((ctx) => {
    rebuildPeople();
    emit('user-join', ctx.userId, {});
  });
  room.onUserLeave((ctx) => {
    rebuildPeople();
    emit('user-leave', ctx.userId, {});
  });
  room.onError((err) => console.warn('로비 오류', err));
  msgAction.onMessage((data, ctx) => {
    if (!data || typeof data !== 'object' || typeof data.t !== 'string') return;
    emit(data.t, ctx.userId, data);
  });

  room
    .getSelf()
    .then((self) => {
      selfId = self.userId;
      status = 'ready';
      presence.set(myPresence()).catch(() => {});
      rebuildPeople();
    })
    .catch((err) => {
      console.error('로비 연결 실패', err);
      status = 'error';
      rebuildPeople();
    });

  window.addEventListener('profile-changed', () => {
    if (status === 'ready') presence.set(myPresence()).catch(() => {});
  });
}

function emit(t, from, data) {
  for (const fn of messageHandlers.get(t) ?? []) {
    try {
      fn(data, from);
    } catch (err) {
      console.error(err);
    }
  }
}

/** 나를 대국 중으로 표시한다(다른 사람이 도전할 수 없게) */
export function setBusy(on) {
  if (busy === on) return;
  busy = on;
  if (status === 'ready') presence.set(myPresence()).catch(() => {});
}

/** 내가 연 방을 목록에 올린다. null이면 내린다(rooms.js) */
export function setRoomInfo(info) {
  roomInfo = info ? { id: info.id, title: info.title, full: Boolean(info.full) } : null;
  if (status === 'ready') presence.set(myPresence()).catch(() => {});
}

export const getSelfId = () => selfId;
export const getStatus = () => (status === 'off' && onlineTabState() === 'elsewhere' ? 'elsewhere' : status);
export const getPeople = () => people;
export const findPerson = (userId) => people.find((p) => p.userId === userId) ?? null;
export const isOnline = (userId) => Boolean(room && userId && room.getUsers()[userId]);

// 온라인을 쓰는 탭이 바뀌면(다른 탭 ↔ 이 탭) 상태를 보는 화면들을 다시 그리게 한다
onOnlineTabChange(() => {
  for (const fn of peopleListeners) fn(people);
});

/** @returns 해제 함수. 바로 한 번 부른다 */
export function onPeopleChange(fn) {
  peopleListeners.add(fn);
  fn(people);
  return () => peopleListeners.delete(fn);
}

/**
 * 메시지 받기. 't'는 종류. 'user-join'·'user-leave'도 같은 방식으로 받는다.
 * @param {(data: object, fromUserId: string) => void} fn
 */
export function onMessage(t, fn) {
  if (!messageHandlers.has(t)) messageHandlers.set(t, new Set());
  messageHandlers.get(t).add(fn);
  return () => messageHandlers.get(t).delete(fn);
}

/** 한 사람에게 보낸다. 연결이 없으면 조용히 실패한다 */
export function sendTo(userId, t, data = {}) {
  if (!msgAction || !userId) return Promise.resolve();
  return msgAction.send({ ...data, t }, { target: userId }).catch((err) => console.warn('보내지 못했어요', t, err));
}

/** 방에 있는 모두에게 보낸다 */
export function sendAll(t, data = {}) {
  if (!msgAction) return Promise.resolve();
  return msgAction.send({ ...data, t }).catch((err) => console.warn('보내지 못했어요', t, err));
}
