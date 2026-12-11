/**
 * 기기 동기화에서 서버 쪽 변경과 이 기기의 기록 중 무엇을 남길지 정한다.
 * 같은 게임이 양쪽에서 바뀌면 updatedAt이 늦은 쪽이 이긴다. 지운 것은 지운 쪽이 이긴다.
 */

/**
 * 서버에서 받은 행 하나를 어떻게 반영할지.
 * @param {{ id: string, data: object|null, deleted: boolean }} row 서버의 행
 * @param {object|null} local 이 기기의 기록(없으면 null)
 * @param {boolean} pending 이 기기에서 바꾸고 아직 보내지 않았는지
 * @returns {'put' | 'remove' | 'skip'}
 */
export function decideRemote(row, local, pending) {
  if (row.deleted) return local || pending ? 'remove' : 'skip';
  if (!row.data) return 'skip';
  if (!local) return pending ? 'skip' : 'put'; // 이 기기에서 지우고 아직 안 보냄: 곧 지움을 보낸다
  return String(row.data.updatedAt ?? '') > String(local.updatedAt ?? '') ? 'put' : 'skip';
}

/**
 * 프로필: 나중에 바꾼 쪽. 바꾼 시각이 없는 프로필(동기화 전에 저장됨)은 서버를 따르고,
 * 서버에 아직 없으면 기본값이 아닌 한 올린다.
 * @param {object} local 이 기기 프로필
 * @param {object|null} remote 서버의 프로필
 * @param {boolean} isDefault 이 기기 프로필이 기본값(닉네임 '나', 로고)인지
 * @returns {'push' | 'pull' | 'same'}
 */
export function decideProfile(local, remote, isDefault = false) {
  if (!remote) return local?.updatedAt || !isDefault ? 'push' : 'same';
  const l = local?.updatedAt ?? '';
  const r = remote?.updatedAt ?? '';
  if (l === r) return 'same';
  return l > r ? 'push' : 'pull';
}

/** 이메일 형식이 대충 맞는지 */
export function looksLikeEmail(text) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(text ?? '').trim());
}
