import { onMessage, sendTo, sendAll, getSelfId, getStatus, publicName } from './lobby.js';
import { getProfile } from '../profile.js';
import { cleanChat, cleanLobbyMessage, mergeLobbyChat } from './sync.js';

/**
 * 로비 채팅(접속한 모두와). 대국 채팅(online-game.js)과 따로다.
 * - 보낼 때는 모두에게 'lchat', 받으면 이 브라우저(localStorage)에 남긴다
 * - 누가 새로 들어오면 이미 있던 사람들이 최근 기록('lchat-hist')을 보내 줘서, 들어오기 전 대화도 보인다
 *   (아무도 없을 때 오간 대화는 남지 않는다. 서버가 없기 때문)
 */
const KEY = 'chess.lobbyChat';
const HISTORY_SEND = 100; // 새로 온 사람에게 보내는 최근 메시지 수

let messages = load();
const listeners = new Set();

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(raw) ? mergeLobbyChat(raw.map(cleanLobbyMessage), []) : [];
  } catch {
    return [];
  }
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(messages));
  } catch (err) {
    console.warn('로비 채팅을 저장하지 못했어요', err);
  }
}

function add(list) {
  const before = messages.length ? messages[messages.length - 1].id : null;
  const merged = mergeLobbyChat(messages, list);
  const changed = merged.length !== messages.length || (merged.length && merged[merged.length - 1].id !== before);
  messages = merged;
  if (!changed) return;
  save();
  for (const fn of listeners) fn(messages);
}

export const getLobbyChat = () => messages;

/** @returns 해제 함수. 바로 한 번 부른다 */
export function onLobbyChat(fn) {
  listeners.add(fn);
  fn(messages);
  return () => listeners.delete(fn);
}

export function canLobbyChat() {
  return getStatus() === 'ready' && Boolean(getSelfId());
}

/** @returns 보냈으면 true */
export function sendLobbyChat(text) {
  const t = cleanChat(text);
  const self = getSelfId();
  if (!t || !canLobbyChat()) return false;
  const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  const msg = { id, from: self, name: publicName(getProfile().nickname, self), text: t, at: Date.now() };
  sendAll('lchat', { msg });
  add([msg]);
  return true;
}

export function startLobbyChat() {
  // 바로 받은 메시지: 보낸 사람(from)은 연결이 확인한 userId로 고친다
  onMessage('lchat', (data, from) => {
    const m = cleanLobbyMessage({ ...data.msg, from });
    if (m) add([m]);
  });
  // 새로 들어온 사람에게 최근 기록을 보낸다
  onMessage('user-join', (_, userId) => {
    if (messages.length) sendTo(userId, 'lchat-hist', { msgs: messages.slice(-HISTORY_SEND) });
  });
  onMessage('lchat-hist', (data) => {
    if (!Array.isArray(data.msgs)) return;
    add(data.msgs.slice(-HISTORY_SEND).map(cleanLobbyMessage).filter(Boolean));
  });
  // 다른 탭에서 받은 메시지도 반영한다
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) add(load());
  });
}
