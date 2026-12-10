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
