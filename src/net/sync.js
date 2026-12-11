/**
 * 온라인 대국 동기화: 두 쪽이 가진 수 목록(LAN)을 비교한다.
 * 새로고침·연결 끊김 뒤 다시 만나면 더 많이 둔 쪽에 맞춘다.
 * @param {string[]} local 내 수 목록
 * @param {string[]} remote 상대가 보낸 수 목록
 * @returns {'same' | 'remote-ahead' | 'local-ahead' | 'conflict'}
 */
export function compareMoves(local, remote) {
  const n = Math.min(local.length, remote.length);
  for (let i = 0; i < n; i++) if (local[i] !== remote[i]) return 'conflict';
  if (local.length === remote.length) return 'same';
  return remote.length > local.length ? 'remote-ahead' : 'local-ahead';
}

/** LAN("e7e8q") → { from, to, promotion? } */
export function parseLan(lan) {
  const m = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(String(lan ?? ''));
  if (!m) return null;
  return m[3] ? { from: m[1], to: m[2], promotion: m[3] } : { from: m[1], to: m[2] };
}

export const CHAT_MAX = 200; // 채팅 한 메시지 글자 수

/** 채팅 메시지 정리: 제어 문자(줄바꿈 등)는 공백으로, 앞뒤 공백 제거, 길이 제한 */
export function cleanChat(text) {
  return String(text ?? '')
    .replace(/\p{Cc}/gu, ' ')
    .trim()
    .slice(0, CHAT_MAX);
}

export const LOBBY_CHAT_KEEP = 200; // 로비 채팅을 브라우저에 남기는 수
const NAME_MAX = 20;

/**
 * 로비 채팅 메시지 하나를 검사·정리한다. 이상하면 null.
 * @returns {{ id: string, from: string, name: string, text: string, at: number } | null}
 */
export function cleanLobbyMessage(m) {
  if (!m || typeof m !== 'object') return null;
  const text = cleanChat(m.text);
  const id = typeof m.id === 'string' ? m.id.slice(0, 64) : '';
  const from = typeof m.from === 'string' ? m.from.slice(0, 128) : '';
  const name = cleanChat(m.name).slice(0, NAME_MAX);
  const at = Number(m.at);
  if (!text || !id || !from || !name || !Number.isFinite(at)) return null;
  return { id, from, name, text, at };
}

/** 두 메시지 목록을 id로 합쳐 시간순으로, 최근 keep개만 */
export function mergeLobbyChat(a, b, keep = LOBBY_CHAT_KEEP) {
  const byId = new Map();
  for (const m of [...a, ...b]) if (m && !byId.has(m.id)) byId.set(m.id, m);
  return [...byId.values()].sort((x, y) => x.at - y.at || x.id.localeCompare(y.id)).slice(-keep);
}

/**
 * 온라인 상대 찾기의 짝짓기. 찾는 사람들(나 포함)을 userId 순으로 줄 세워 둘씩 짝짓는다.
 * 모두 같은 목록을 보면 같은 짝이 나온다. 짝의 앞사람이 요청을 보낸다.
 * @returns {{ partner: string, initiate: boolean } | null} 짝이 없으면 null
 */
export function pickPartner(selfId, seekerIds) {
  const ids = [...new Set([selfId, ...seekerIds])].sort();
  const i = ids.indexOf(selfId);
  if (i % 2 === 1) return { partner: ids[i - 1], initiate: false };
  return ids[i + 1] ? { partner: ids[i + 1], initiate: true } : null;
}
