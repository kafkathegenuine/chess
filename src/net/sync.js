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

/**
 * 다시 만났을 때 어떻게 맞출지. 무르기를 한 횟수(tb)가 많은 쪽이 더 최근 국면을 안다:
 * 그쪽에 맞춰 공통 부분까지 되돌리고 나머지를 둔다(수가 더 많은 쪽이 이기면 무른 수가 되살아난다).
 * 횟수가 같으면 예전처럼 수가 더 많은 쪽에 맞춘다.
 * @returns {{ keep: number, add: string[], tb: number, iKnowMore: boolean } | null} keep: 남길 내 수 개수, add: 그 뒤에 둘 수, tb: 맞춘 뒤 내 무르기 횟수. 서로 다르게 갈라졌으면 null
 */
export function planSync(local, remote, localTb = 0, remoteTb = 0) {
  if (remoteTb > localTb) {
    let k = 0;
    while (k < local.length && k < remote.length && local[k] === remote[k]) k++;
    return { keep: k, add: remote.slice(k), tb: remoteTb, iKnowMore: false };
  }
  if (remoteTb < localTb) return { keep: local.length, add: [], tb: localTb, iKnowMore: true }; // 상대가 모르는 무르기를 알려 준다
  const cmp = compareMoves(local, remote);
  if (cmp === 'conflict') return null;
  if (cmp === 'remote-ahead') return { keep: local.length, add: remote.slice(local.length), tb: localTb, iKnowMore: false };
  return { keep: local.length, add: [], tb: localTb, iKnowMore: cmp === 'local-ahead' };
}

/**
 * 무르기로 되돌릴 수: 내 마지막 수까지. 상대가 이미 응수했으면 그 수와 함께 2, 아니면 1, 무를 게 없으면 0.
 * @param {{ color: string }[]} history
 */
export function takebackPlies(history, myColor) {
  const n = history.length;
  if (!n) return 0;
  if (history[n - 1].color === myColor) return 1;
  return n >= 2 && history[n - 2].color === myColor ? 2 : 0;
}

/**
 * 상대가 보낸 무르기 요청이 지금 국면에 맞는지: 같은 수 개수에서 보냈고, 되돌릴 첫 수가 상대(요청한 쪽)의 수여야 한다.
 * @param {{ color: string }[]} history 내 수 목록
 * @param {string} myColor 내 색
 */
export function validTakeback(history, myColor, { len, plies } = {}) {
  if (len !== history.length || (plies !== 1 && plies !== 2)) return false;
  return plies === takebackPlies(history, myColor === 'white' ? 'black' : 'white');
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
