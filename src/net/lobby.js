import { getProfile } from '../profile.js';
import { onlineTabState, onOnlineTabChange } from './online-tab.js';
import { cloudEnabled, getClient } from './cloud.js';
import { peopleFromPresence, messageFor, publicName, publicAvatar } from './lobby-people.js';

export { publicName };

/**
 * 접속자 목록(로비). Supabase 실시간 채널 하나에 모두 들어온다.
 * - 각자 자기 상태(닉네임·프로필 이미지·대국 중 여부·연 방)를 채널의 접속 상태(presence)로 올린다
 * - 메시지는 채널 방송(broadcast) 'm'에 { from, to, data: { t: 종류, ...내용 } }로 보낸다. to가 없으면 모두에게
 * 예전엔 Trystero(기기끼리 직접 연결, WebRTC)를 썼는데 휴대폰 통신망(LTE)에선 직접 연결이 막혀 서로 안 보였다.
 * 채널은 Supabase 서버가 전달해 주니 어떤 망에서도 닿는다.
 *
 * userId는 브라우저마다 고정이라(같은 브라우저의 탭끼리는 같다) 새로고침해도 같은 사람으로 본다.
 */
// 개발 서버는 다른 채널을 써서 배포된 사이트의 접속자 목록에 섞이지 않게 한다
const CHANNEL = import.meta.env.DEV ? 'archess-lobby-dev' : 'archess-lobby';
const ID_KEY = 'chess.lobbyId';

let channel = null;
let selfId = null;
let status = 'off'; // 'off' | 'connecting' | 'ready' | 'error'. 다른 탭이 온라인을 쓰면 getStatus()는 'elsewhere'
let wasReady = false;
let busy = false;
let roomInfo = null; // 내가 연 방 { id, title, full, time }. 접속자들의 방 목록에 보인다
let people = [];
let onlineIds = new Set();
const peopleListeners = new Set();
const messageHandlers = new Map(); // t → Set<fn>

function newUserId() {
  const abc = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  const bytes = crypto.getRandomValues(new Uint8Array(22));
  return Array.from(bytes, (b) => abc[b % abc.length]).join('');
}

/** 브라우저마다 고정된 내 id. 개발 중 주소에 ?newid 를 붙이면 탭마다 다른 사람이 된다(한 브라우저에서 두 사람 흉내) */
function loadUserId() {
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('newid')) return newUserId();
  try {
    let id = localStorage.getItem(ID_KEY);
    if (!id) {
      id = newUserId();
      localStorage.setItem(ID_KEY, id);
    }
    return id;
  } catch {
    return newUserId();
  }
}

function myPresence() {
  const p = getProfile();
  return { nickname: p.nickname, avatar: publicAvatar(p.avatar), busy, room: roomInfo };
}

function track() {
  if (status === 'ready') channel.track(myPresence()).catch(() => {});
}

function notifyPeople() {
  for (const fn of peopleListeners) fn(people);
}

/** 채널의 접속 상태가 바뀌면: 목록을 다시 만들고, 새로 온 사람·떠난 사람을 알린다 */
function syncPeople() {
  const state = channel?.presenceState() ?? {};
  const next = new Set(Object.keys(state).filter((id) => id !== selfId && state[id]?.length));
  const joined = [...next].filter((id) => !onlineIds.has(id));
  const left = [...onlineIds].filter((id) => !next.has(id));
  onlineIds = next;
  people = peopleFromPresence(state, selfId);
  notifyPeople();
  for (const id of joined) emit('user-join', id, {});
  for (const id of left) emit('user-leave', id, {});
}

/** 앱을 열 때 한 번 부른다 */
export function startLobby() {
  if (status !== 'off') return;
  if (!cloudEnabled) {
    status = 'error';
    notifyPeople();
    return;
  }
  status = 'connecting';
  selfId = loadUserId();
  getClient()
    .then((client) => {
      channel = client.channel(CHANNEL, { config: { presence: { key: selfId }, broadcast: { self: false } } });
      channel.on('presence', { event: 'sync' }, syncPeople);
      channel.on('broadcast', { event: 'm' }, ({ payload }) => {
        const m = messageFor(payload, selfId);
        if (m) emit(m.data.t, m.from, m.data);
      });
      // 다시 연결될 때마다(앱이 뒤로 갔다 돌아오는 등) SUBSCRIBED가 다시 오고, 그때 내 상태를 다시 올린다
      channel.subscribe((s, err) => {
        if (s === 'SUBSCRIBED') {
          status = 'ready';
          wasReady = true;
          track();
          syncPeople();
        } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') {
          if (err) console.warn('로비 연결 오류', err);
          status = wasReady ? 'connecting' : 'error';
          notifyPeople();
        }
      });
    })
    .catch((err) => {
      console.error('로비 연결 실패', err);
      status = 'error';
      notifyPeople();
    });

  window.addEventListener('profile-changed', track);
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
  track();
}

/** 내가 연 방을 목록에 올린다. null이면 내린다(rooms.js) */
export function setRoomInfo(info) {
  roomInfo = info ? { id: info.id, title: info.title, full: Boolean(info.full), time: info.time ?? null } : null;
  track();
}

/** 내 id. 채널에 들어가기 전에는 null(rooms.js는 이것으로 '아직 연결하는 중'을 안다) */
export const getSelfId = () => (wasReady ? selfId : null);
export const getStatus = () => (status === 'off' && onlineTabState() === 'elsewhere' ? 'elsewhere' : status);
export const getPeople = () => people;
export const findPerson = (userId) => people.find((p) => p.userId === userId) ?? null;
export const isOnline = (userId) => Boolean(userId && onlineIds.has(userId));

// 온라인을 쓰는 탭이 바뀌면(다른 탭 ↔ 이 탭) 상태를 보는 화면들을 다시 그리게 한다
onOnlineTabChange(notifyPeople);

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

function send(to, t, data) {
  if (!channel || !selfId) return Promise.resolve();
  return channel
    .send({ type: 'broadcast', event: 'm', payload: { from: selfId, to, data: { ...data, t } } })
    .then((r) => {
      if (r !== 'ok') console.warn('보내지 못했어요', t, r);
    })
    .catch((err) => console.warn('보내지 못했어요', t, err));
}

/** 한 사람에게 보낸다. 연결이 없으면 조용히 실패한다 */
export const sendTo = (userId, t, data = {}) => (userId ? send(userId, t, data) : Promise.resolve());

/** 채널에 있는 모두에게 보낸다 */
export const sendAll = (t, data = {}) => send(null, t, data);
