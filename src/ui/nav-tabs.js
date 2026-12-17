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
  if (path === '#/profile') return 'profile';
  return null;
}
