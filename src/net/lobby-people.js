import { DEFAULT_PROFILE } from '../profile.js';
import { cleanTime } from '../core/time-control.js';

/**
 * 로비의 순수 계산들: Supabase 실시간 채널의 접속 상태(presence)로 접속자 목록을 만들고, 받은 메시지를 고른다.
 * (연결은 lobby.js)
 */
export const PHOTO_MAX_CHARS = 40000; // 사진 프로필이 너무 크면 로고로 보낸다
const NICK_MAX = 20;

/** 다른 사람에게 보이는 이름. 닉네임을 정하지 않았으면(기본 '나') 'Guest-Ne5h' */
export function publicName(nickname, userId) {
  const n = String(nickname ?? '').trim();
  if (n && n !== DEFAULT_PROFILE.nickname) return n.slice(0, NICK_MAX);
  const tag = String(userId ?? '').replace(/[^0-9a-z]/gi, '').slice(0, 4);
  return tag ? `Guest-${tag}` : 'Guest';
}

/** 상대에게 보낼 프로필 이미지: 사진이 크면 로고 */
export function publicAvatar(avatar) {
  if (avatar?.type === 'photo') return avatar.dataUrl?.length <= PHOTO_MAX_CHARS ? avatar : { type: 'logo' };
  if (avatar?.type === 'piece') return { type: 'piece', role: String(avatar.role) };
  return { type: 'logo' };
}

/** 남이 올린 방 정보 검사 */
function cleanRoom(r) {
  if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !r.id || r.id.length > 64) return null;
  const title = String(r.title ?? '').replace(/\p{Cc}/gu, ' ').trim().slice(0, 30);
  return { id: r.id, title, full: Boolean(r.full), time: cleanTime(r.time) };
}

const validPresence = (v) => v && typeof v === 'object' && typeof v.nickname === 'string' && v.nickname.length <= 100;

/**
 * 채널의 접속 상태 → 접속자 목록(나 빼고, 닉네임 순).
 * 같은 사람(userId)이 여러 번 올렸으면(탭 여럿, 다시 올림) 마지막 것을 쓴다.
 * @param {Record<string, object[]>} state channel.presenceState()
 * @param {string} selfId
 */
export function peopleFromPresence(state, selfId) {
  return Object.entries(state ?? {})
    .filter(([id]) => id !== selfId)
    .map(([id, metas]) => [id, metas?.[metas.length - 1]])
    .filter(([, p]) => validPresence(p))
    .map(([id, p]) => ({
      userId: id,
      nickname: publicName(p.nickname, id),
      avatar: publicAvatar(p.avatar),
      busy: Boolean(p.busy),
      room: p.busy ? null : cleanRoom(p.room),
    }))
    .sort((a, b) => a.nickname.localeCompare(b.nickname, 'ko'));
}

/**
 * 채널로 받은 메시지 { from, to, data } 중 이 사람이 받을 것만. to가 없으면 모두에게 보낸 것.
 * @returns {{ from: string, data: object } | null}
 */
export function messageFor(msg, selfId) {
  if (!msg || typeof msg !== 'object' || typeof msg.from !== 'string' || msg.from === selfId) return null;
  if (msg.to && msg.to !== selfId) return null;
  const { data } = msg;
  if (!data || typeof data !== 'object' || typeof data.t !== 'string') return null;
  return { from: msg.from, data };
}
