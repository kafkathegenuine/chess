import logoUrl from '../assets/logo.png';
import { go } from '../router.js';
import { getProfile } from '../profile.js';
import { getSyncState } from '../net/cloud-sync.js';
import { avatarPortrait } from './portrait.js';

/**
 * 모든 화면 위의 캡션 막대. 왼쪽은 로고(누르면 홈), 오른쪽은 손님이면 '로그인' 글자,
 * 로그인했으면 28px 사진. 둘 다 프로필 페이지로 간다(구글 로그인은 그 페이지에서 한다).
 * 이동은 go()로: 대전 중이면 저장 여부를 먼저 묻는다.
 * @param {HTMLElement} host
 */
export function createTopbar(host) {
  host.className = 'topbar';
  host.innerHTML = `
    <a class="logo" href="#/" aria-label="Archess 홈"><img src="${logoUrl}" alt="" width="16" height="22" />Archess</a>
    <div data-me></div>`;
  const me = host.querySelector('[data-me]');

  host.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    go(a.getAttribute('href'));
  });

  function render() {
    if (getSyncState().user) {
      me.innerHTML = `<a class="topbar-me" href="#/profile" aria-label="프로필">${avatarPortrait(getProfile().avatar)}</a>`;
    } else {
      me.innerHTML = `<a class="caption" href="#/profile">로그인</a>`;
    }
  }

  window.addEventListener('profile-changed', render);
  window.addEventListener('sync-changed', render);
  render();
}
