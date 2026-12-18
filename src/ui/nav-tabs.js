import { resolveRedirect } from '../router.js';

/**
 * 아래 네비게이션 바에서 지금 화면에 맞는 탭. 홈·프로필만 화면이고(로비는 팝업),
 * 대국·복기·준비·온라인에서는 고른 탭이 없다.
 * @param {string} hash location.hash
 * @returns {'home' | 'profile' | null}
 */
export function tabForHash(hash) {
  const h = !hash || hash === '#' ? '#/' : hash;
  const path = resolveRedirect(h) ?? h;
  if (path === '#/') return 'home';
  if (path === '#/profile' || path.startsWith('#/profile/')) return 'profile';
  return null;
}

const TAB_ORDER = ['home', 'profile']; // 네비게이션 바의 왼쪽 → 오른쪽

/**
 * 탭을 옮길 때 화면을 미는 방향. 오른쪽 탭으로 가면 'next'(내용이 오른쪽에서 들어온다),
 * 왼쪽 탭으로 가면 'prev'. 같은 탭이거나, 한쪽이 탭 화면이 아니거나(대국 등), 처음 열 때(from 없음)는 null.
 * @param {string | null} fromHash 떠나는 주소
 * @param {string} toHash 가는 주소
 * @returns {'next' | 'prev' | null}
 */
export function tabMove(fromHash, toHash) {
  if (fromHash == null) return null;
  const a = TAB_ORDER.indexOf(tabForHash(fromHash));
  const b = TAB_ORDER.indexOf(tabForHash(toHash));
  if (a < 0 || b < 0 || a === b) return null;
  return b > a ? 'next' : 'prev';
}
