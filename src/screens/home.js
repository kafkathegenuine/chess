import { navigate } from '../router.js';
import { startGame } from '../game-start.js';
import { getStatus, onPeopleChange } from '../net/lobby.js';
import { startSeek, stopSeek, seekingSince, onOnlineChange } from '../net/online-game.js';
import { mountLobby } from '../ui/lobby-popover.js';
import { go } from '../router.js';
import { getProfile } from '../profile.js';
import { getSyncState } from '../net/cloud-sync.js';
import { avatarPortrait } from '../ui/portrait.js';
import { icon } from '../ui/icons.js';

/** 기물 순서 = 모드 순서: 폰 로컬, 나이트 봇, 비숍 코치, 룩 온라인 */
const MODES = ['로컬', '봇', '코치', '온라인'];
const ONLINE = 3;
const START = 1; // 처음엔 나이트(봇)

const elapsed = (since) => {
  const sec = Math.max(0, Math.floor((Date.now() - since) / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
};

/**
 * 홈: 흰 바탕에 검은 3D 기물 회전판. 가운데 기물을 누르면 그 모드로 들어간다.
 * 로고는 위 막대(topbar.js)가 맡는다. 홈에서는 위 막대의 프로필을 숨기고, 아래 가운데 유리 알약 하나(프로필·로비 아이콘)가 대신한다.
 * 3D 코드는 여기서만 import()로 불러온다. WebGL이 없거나 기물을 못 불러오면 글자 버튼 네 개로 대신한다.
 */
export function mount(container) {
  const root = document.createElement('main');
  root.className = 'home';
  root.innerHTML = `
    <div class="home-stage" data-stage></div>
    <div class="home-label" data-label>
      <nav class="home-modes glass" data-modes aria-label="모드"><span class="home-modes-lens" aria-hidden="true"></span></nav>
      <div class="home-sub" data-sub aria-live="polite"></div>
    </div>
    <nav class="home-fallback" data-fallback aria-label="새 게임" hidden></nav>
    <div class="home-dock glass">
      <a class="dock-btn home-me" href="#/profile" data-me></a>
      <div data-lobby></div>
    </div>`;
  container.append(root);
  const $ = (sel) => root.querySelector(sel);

  let alive = true;
  let busy = false;
  let current = START;
  let carousel = null;
  let fallback = false;

  // ----- 모드 시작 -----
  async function activate(i) {
    if (busy || !alive) return; // 진행 중인 동작이 있으면 두 번째 누름은 무시
    busy = true;
    try {
      if (i === 0) {
        const id = await startGame({ mode: 'local' });
        if (id && alive) navigate(`#/game/${id}`);
      } else if (i === 1) navigate('#/setup/bot');
      else if (i === 2) navigate('#/setup/coach');
      else if (i === ONLINE) {
        if (seekingSince()) stopSeek();
        else if (getStatus() === 'ready') await startSeek();
      }
    } finally {
      busy = false;
      renderLabel();
    }
  }

  function nameFor(i) {
    if (i === ONLINE && seekingSince()) return elapsed(seekingSince());
    return MODES[i];
  }
  function subFor(i) {
    if (i !== ONLINE || seekingSince()) return '';
    const s = getStatus();
    if (s === 'error') return '연결하지 못했어요';
    if (s !== 'ready') return '연결하는 중';
    return '';
  }
  // 기물 아래: 모드 이름 네 개가 든 유리 캡슐. 지금 모드 뒤에 맑은 유리 방울(렌즈)이 따라 움직인다.
  // 다른 이름을 누르면 그 기물로 넘어가고, 지금 모드 이름을 누르면 기물을 누른 것과 같다.
  const modesNav = $('[data-modes]');
  const lens = modesNav.querySelector('.home-modes-lens');
  const modeBtns = MODES.map((_, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'home-mode-btn';
    b.addEventListener('click', () => {
      if (!carousel) return;
      if (i !== current) return carousel.select(i);
      carousel.press(); // 들렸다 내려앉는 모양만
      activate(i);
    });
    modesNav.append(b);
    return b;
  });
  // 렌즈는 앞쪽 끝이 빨리, 뒤쪽 끝이 늦게 따라가서 움직일 때 물방울처럼 늘어났다 줄어든다
  let lensAt = current;
  function placeLens(animate = true) {
    const b = modeBtns[current];
    const fast = '0.28s cubic-bezier(0.3, 1.2, 0.4, 1)';
    const slow = '0.5s cubic-bezier(0.3, 1.25, 0.4, 1)';
    if (!animate || !modesNav.classList.contains('lens-ready')) lens.style.transition = 'none';
    else if (current > lensAt) lens.style.transition = `right ${fast}, left ${slow}`;
    else if (current < lensAt) lens.style.transition = `left ${fast}, right ${slow}`;
    lens.style.left = `${b.offsetLeft}px`;
    lens.style.right = `${modesNav.clientWidth - b.offsetLeft - b.offsetWidth}px`;
    lensAt = current;
  }
  const barObserver = new ResizeObserver(() => placeLens(false)); // 글꼴이 늦게 오거나 찾는 시간 글자 폭이 바뀌어도 맞춘다
  barObserver.observe(modesNav);

  function renderLabel() {
    if (fallback) return renderFallback();
    $('[data-sub]').textContent = subFor(current);
    modeBtns.forEach((b, i) => {
      b.textContent = nameFor(i);
      b.setAttribute('aria-current', String(i === current));
    });
    placeLens();
  }

  // ----- 대체 화면: 글자 버튼 네 개 -----
  function renderFallback() {
    const nav = $('[data-fallback]');
    if (!nav.children.length) {
      MODES.forEach((_, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'home-mode';
        b.addEventListener('click', () => activate(i));
        nav.append(b);
      });
    }
    [...nav.children].forEach((b, i) => {
      b.textContent = nameFor(i);
      b.disabled = i === ONLINE && !seekingSince() && getStatus() !== 'ready';
    });
  }

  // ----- 회전판 불러오기 -----
  import('../home3d/scene.js')
    .then(({ mountCarousel }) =>
      mountCarousel($('[data-stage]'), {
        index: START,
        onChange: (i) => {
          current = i;
          renderLabel();
        },
        onActivate: activate,
      }),
    )
    .then((c) => {
      if (!alive) return c.destroy(); // 불러오는 사이에 떠났으면 바로 치운다
      carousel = c;
      root.classList.add('ready');
      requestAnimationFrame(() => modesNav.classList.add('lens-ready')); // 처음 자리 잡을 때는 미끄러지지 않게
    })
    .catch((err) => {
      if (!alive) return;
      console.error('3D 홈을 그리지 못했어요', err);
      fallback = true;
      $('[data-label]').hidden = true;
      $('[data-fallback]').hidden = false;
      renderFallback();
    });

  // ----- 온라인 찾기·로비 상태 -----
  const tick = setInterval(() => seekingSince() && renderLabel(), 1000);
  const offOnline = onOnlineChange(renderLabel);
  const offPeople = onPeopleChange(() => renderLabel());
  const offLobby = mountLobby($('[data-lobby]'));

  // ----- 프로필 아이콘: 손님이면 사람 모양, 로그인했으면 내 사진 -----
  const meLink = $('[data-me]');
  function renderMe() {
    const signed = Boolean(getSyncState().user);
    meLink.innerHTML = signed ? avatarPortrait(getProfile().avatar) : icon('user', 20);
    meLink.setAttribute('aria-label', signed ? '프로필' : '로그인');
    meLink.title = signed ? '프로필' : '로그인';
  }
  meLink.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    go('#/profile');
  });
  window.addEventListener('profile-changed', renderMe);
  window.addEventListener('sync-changed', renderMe);
  renderMe();
  document.body.classList.add('on-home');
  renderLabel();

  return () => {
    alive = false;
    stopSeek(); // 홈을 떠나면 상대 찾기를 그만둔다
    clearInterval(tick);
    barObserver.disconnect();
    offOnline();
    offPeople();
    offLobby();
    window.removeEventListener('profile-changed', renderMe);
    window.removeEventListener('sync-changed', renderMe);
    document.body.classList.remove('on-home');
    carousel?.destroy();
  };
}
