import logoUrl from '../assets/logo.png';
import { go } from '../router.js';
import { getProfile } from '../profile.js';
import { getSyncState } from '../net/cloud-sync.js';
import { avatarPortrait } from './portrait.js';
import { icon } from './icons.js';
import { mountLobby } from './lobby-popover.js';
import { tabForHash } from './nav-tabs.js';
import { refractGlass } from './glass-refraction.js';

/**
 * 모든 화면 아래 가운데에 뜨는 리퀴드 글라스 네비게이션 바(iOS 탭 바 모양).
 * 탭 세 개: 프로필 | 로고(홈) | 로비. 지금 화면의 탭 아래에는 밝은 렌즈가 깔리고, 탭을 바꾸면 렌즈가 미끄러져 간다.
 * 로비는 화면이 아니라 바 위로 뜨는 팝업이라, 팝업이 열려 있는 동안 렌즈가 로비로 간다.
 * 이동은 go()로: 대전 중이면 저장 여부를 먼저 묻는다.
 *
 * 유리: 홈에서는 홈의 WebGL 장면(<liquid-glass>)이 3D 기물까지 굴절시키도록 홈이 바를 자기 안으로 옮겨 간다
 * (attachTo). 다른 화면에서는 SVG 굴절(glass-refraction.js, 크롬 계열)이나 CSS 흐림 유리.
 * @param {HTMLElement} host 바를 담을 곳(#nav). 바 바로 위로 로비 팝업이 뜬다
 * @returns {{ attachTo(scene: HTMLElement | null): void }}
 */
export function createNavbar(host) {
  host.className = 'nav';
  host.innerHTML = `
    <nav class="nav-bar glass" aria-label="메뉴">
      <span class="nav-lens" aria-hidden="true"></span>
      <a class="nav-tab" href="#/profile" data-tab="profile"><span class="nav-icon" data-me></span><span class="nav-label" data-me-label></span></a>
      <a class="nav-tab nav-home" href="#/" data-tab="home" aria-label="홈"><img class="nav-logo" src="${logoUrl}" alt="" width="20" height="28" /><span class="nav-label">홈</span></a>
      <div class="nav-tab-slot" data-tab="lobby"></div>
    </nav>`;
  const bar = host.querySelector('.nav-bar');
  const lens = host.querySelector('.nav-lens');
  const parent = host.parentNode;
  const anchor = host.nextSibling;

  bar.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    go(a.getAttribute('href'));
  });

  // ----- 로비: 탭 자리에 버튼, 팝업은 바 바깥(host)에 -----
  mountLobby(host.querySelector('[data-tab="lobby"]'), { popHost: host, label: '로비', iconSize: 24 });
  const lobbyBtn = host.querySelector('.lobby-btn');
  lobbyBtn.classList.add('nav-tab');
  lobbyBtn.dataset.tab = 'lobby';
  const pop = host.querySelector('.lobby-pop');
  new MutationObserver(placeLens).observe(lobbyBtn, { attributes: true, attributeFilter: ['aria-expanded'] });

  // ----- 프로필 탭: 손님이면 사람 모양 + '로그인', 로그인했으면 내 사진 + '프로필' -----
  function renderMe() {
    const signed = Boolean(getSyncState().user);
    host.querySelector('[data-me]').innerHTML = signed ? avatarPortrait(getProfile().avatar) : icon('user', 24);
    host.querySelector('[data-me-label]').textContent = signed ? '프로필' : '로그인';
  }
  window.addEventListener('profile-changed', renderMe);
  window.addEventListener('sync-changed', renderMe);
  renderMe();

  // ----- 렌즈: 지금 탭 아래로 미끄러진다. 옮겨 갈 때만 잠깐 부풀어 오른다 -----
  // CSS 전환은 쓰지 않는다: 홈을 오갈 때 바가 홈 장면 안팎으로 옮겨지면 CSS 전환·애니메이션은 끊기지만,
  // 스크립트 애니메이션(Element.animate)은 옮겨져도 이어진다
  let lensTab = null;
  let lensX = 0;
  let lensW = 0;
  let lensAnim = null;
  function slideLens(x0, w0, x1, w1) {
    lensAnim?.cancel();
    const glow = document.body.classList.contains('bg-dark') ? 'rgba(255, 255, 255, 0.3)' : 'rgba(255, 255, 255, 0.7)';
    lensAnim = lens.animate(
      [
        { translate: `${x0}px 0`, width: `${w0}px`, scale: '1 1' },
        { offset: 0.35, scale: '1.12 1.26', backgroundColor: glow, boxShadow: '0 8px 22px rgba(0, 0, 0, 0.14), inset 0 0 0 0.5px rgba(255, 255, 255, 0.95), inset 0 1.5px 1px #fff' },
        { translate: `${x1}px 0`, width: `${w1}px`, scale: '1 1' },
      ],
      { duration: 560, easing: 'cubic-bezier(0.3, 1.15, 0.45, 1)' },
    );
  }
  function placeLens() {
    const name = lobbyBtn.getAttribute('aria-expanded') === 'true' ? 'lobby' : tabForHash(location.hash);
    for (const t of bar.querySelectorAll('.nav-tab')) {
      if (t.dataset.tab === name && name !== 'lobby') t.setAttribute('aria-current', 'page');
      else t.removeAttribute('aria-current');
      t.classList.toggle('active', t.dataset.tab === name);
    }
    const tab = name && bar.querySelector(`.nav-tab[data-tab="${name}"]`);
    if (!tab) {
      lens.classList.remove('on');
      lensTab = null;
      return;
    }
    const b = bar.getBoundingClientRect();
    const r = tab.getBoundingClientRect();
    const x = r.left - b.left;
    const w = r.width;
    lens.style.setProperty('--x', `${x.toFixed(1)}px`);
    lens.style.setProperty('--w', `${w.toFixed(1)}px`);
    if (lensTab && lensTab !== name) slideLens(lensX, lensW, x, w);
    lens.classList.add('on');
    lensTab = name;
    lensX = x;
    lensW = w;
  }
  window.addEventListener('hashchange', placeLens);
  new ResizeObserver(placeLens).observe(bar);
  placeLens();

  // ----- 유리 -----
  const refraction = [refractGlass(bar), refractGlass(pop)];

  api = {
    /**
     * 바(와 로비 팝업)를 WebGL 리퀴드 글라스 장면 안으로 옮기거나(scene), 원래 자리로 돌려놓는다(null).
     * 장면 안에서는 glass 속성을 달아 장면이 굴절을 그리게 하고, SVG 굴절은 끈다.
     */
    attachTo(scene) {
      if (scene) scene.append(host);
      else parent.insertBefore(host, anchor?.parentNode === parent ? anchor : null);
      for (const el of [bar, pop]) el.toggleAttribute('glass', Boolean(scene));
      refraction.forEach((r) => r.setEnabled(!scene));
      placeLens();
    },
  };
  return api;
}

let api = null;
/** 홈이 바를 자기 WebGL 장면 안으로 데려가고(scene) 떠날 때 돌려놓는다(null) */
export function attachNav(scene) {
  api?.attachTo(scene);
}
