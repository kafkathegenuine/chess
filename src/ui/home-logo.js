import logoUrl from '../assets/logo.png';
import { navigate } from '../router.js';

/**
 * 화면 왼쪽 위의 로고. 누르면 홈으로 간다.
 * beforeLeave가 있으면 먼저 부르고, 참을 돌려줄 때만 홈으로 간다.
 */
export function createHomeLogo({ beforeLeave = null } = {}) {
  const a = document.createElement('a');
  a.className = 'home-logo';
  a.href = '#/';
  a.title = '홈';
  a.setAttribute('aria-label', '홈');
  a.innerHTML = `<img src="${logoUrl}" alt="" width="22" height="30" />`;
  if (beforeLeave) {
    let asking = false;
    a.addEventListener('click', async (e) => {
      e.preventDefault();
      if (asking) return;
      asking = true;
      try {
        if (await beforeLeave()) navigate('#/');
      } finally {
        asking = false;
      }
    });
  }
  return a;
}
