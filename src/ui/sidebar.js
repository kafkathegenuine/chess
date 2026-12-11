import logoUrl from '../assets/logo.png';
import { listGames } from '../storage/games-repo.js';
import { getProfile } from '../profile.js';
import { getPref, setPref } from '../prefs.js';
import { go } from '../router.js';
import { icon } from './icons.js';
import { createMenu } from './menu.js';
import { gamePortrait, avatarPortrait } from './portrait.js';
import { matchLabel, shortOutcome, formatDateTime, TERMINATION_LABEL } from './labels.js';
import { openProfileDialog } from './profile-dialog.js';
import { showToast } from './toast.js';
import { cloudEnabled, signInWithGoogle, signOut } from '../net/cloud.js';
import { onPeopleChange, getSelfId, publicName } from '../net/lobby.js';
import { getSyncState } from '../net/cloud-sync.js';

/**
 * 모든 화면 왼쪽의 사이드바: 홈, 대전 기록(최신순, 스크롤, 상대만 적는다), 내 프로필.
 * 진행 중인 게임은 기록 맨 위에 '두는 중'으로 보이고, 홈에서도 이어 둘 수 있다.
 * 앱 안의 이동은 go()를 거쳐 대전 중이면 먼저 묻는다.
 * 왼쪽 위 로고는 사이드바를 여닫는다: 넓은 화면에서는 접고 펴고(기억함), 좁은 화면에서는 서랍을 연다.
 * @param {HTMLElement} host
 */
export function createSidebar(host) {
  const aside = document.createElement('aside');
  aside.className = 'sidebar';
  aside.innerHTML = `
    <button type="button" class="sb-brand" title="사이드바 닫기" aria-label="사이드바 닫기"><img src="${logoUrl}" alt="" width="22" height="30" /></button>
    <nav class="sb-nav">
      <a class="sb-item" href="#/" data-home>${icon('home')}<span>홈</span></a>
    </nav>
    <div class="sb-label">대전 기록</div>
    <ul class="sb-games" data-games></ul>
    <div class="sb-profile" data-profile></div>`;

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'sb-toggle';
  toggle.title = '사이드바 열기';
  toggle.setAttribute('aria-label', '사이드바 열기');
  toggle.innerHTML = `<img src="${logoUrl}" alt="" width="22" height="30" />`;
  const backdrop = document.createElement('div');
  backdrop.className = 'sb-backdrop';
  host.append(aside, toggle, backdrop);

  const $ = (sel) => aside.querySelector(sel);
  let games = [];

  // 좁은 화면: 서랍(sb-open). 넓은 화면: 접기(sb-collapsed, html에 붙여 보드 크기 계산에 반영)
  const narrow = window.matchMedia('(max-width: 900px)');
  const setOpen = (open) => document.body.classList.toggle('sb-open', open);
  const setCollapsed = (collapsed) => {
    document.documentElement.classList.toggle('sb-collapsed', collapsed);
    setPref('sidebarCollapsed', collapsed);
  };
  const html = document.documentElement;
  // 처음 그릴 때는 접힌 상태로 바로 시작한다(애니메이션 없이)
  html.classList.add('sb-init');
  html.classList.toggle('sb-collapsed', getPref('sidebarCollapsed'));
  requestAnimationFrame(() => requestAnimationFrame(() => html.classList.remove('sb-init')));
  // 창 크기를 바꾸는 동안에는 서랍·접기 애니메이션을 끈다(경계를 넘을 때 미끄러지지 않게)
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    html.classList.add('resizing');
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => html.classList.remove('resizing'), 200);
  });
  // 좁은 화면에서 넓은 화면으로 가면 열린 서랍은 닫아 둔다
  narrow.addEventListener('change', () => setOpen(false));
  toggle.addEventListener('click', () => (narrow.matches ? setOpen(true) : setCollapsed(false)));
  $('.sb-brand').addEventListener('click', () => (narrow.matches ? setOpen(false) : setCollapsed(true)));
  backdrop.addEventListener('click', () => setOpen(false));

  // 사이드바 안의 링크는 모두 go()로: 대전 중이면 저장 여부를 먼저 묻는다
  aside.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    setOpen(false);
    go(a.getAttribute('href'));
  });

  // ----- 프로필: 로그인하지 않았으면 옆에 '로그인' 버튼 -----
  const profileHost = $('[data-profile]');
  // 프로필 수정(사진·닉네임)은 로그인한 사람만. 손님은 홈 접속자 목록에서 닉네임만 바꾼다
  const profileMenu = createMenu(profileHost, () => {
    const member = Boolean(getSyncState().user);
    return [
      member && { label: '프로필 수정', icon: 'user', onSelect: openProfileDialog },
      { label: '설정', icon: 'settings', onSelect: () => (setOpen(false), go('#/settings')) },
      member && { separator: true },
      member && { label: '로그아웃', icon: 'logout', onSelect: logout },
    ];
  }, { placement: 'up', align: 'left', label: '프로필과 설정', trigger: '', triggerClass: 'sb-me' });
  const loginBtn = document.createElement('button');
  loginBtn.type = 'button';
  loginBtn.className = 'sb-login';
  loginBtn.textContent = '로그인';
  loginBtn.title = '구글 계정으로 로그인하면 다른 기기에서도 기록이 이어져요';
  loginBtn.addEventListener('click', async () => {
    loginBtn.disabled = true;
    try {
      await signInWithGoogle(); // 구글 화면으로 넘어간다
    } catch (err) {
      console.error(err);
      showToast('로그인 화면을 열지 못했어요. 잠시 뒤에 다시 해 주세요.');
      loginBtn.disabled = false;
    }
  });
  if (cloudEnabled) profileHost.append(loginBtn);

  async function logout() {
    await signOut().catch(() => {});
    showToast('로그아웃했어요.');
  }

  function renderProfile() {
    const p = getProfile();
    profileMenu.button.innerHTML = `${avatarPortrait(p.avatar)}<span class="sb-me-name"></span>`;
    profileMenu.button.querySelector('.sb-me-name').textContent = publicName(p.nickname, getSelfId() ?? '');
    loginBtn.hidden = !cloudEnabled || Boolean(getSyncState().user);
  }

  // ----- 대전기록 -----
  function renderGames() {
    const ul = $('[data-games]');
    ul.replaceChildren();
    if (!games.length) {
      const li = document.createElement('li');
      li.className = 'sb-empty';
      li.textContent = '아직 둔 게임이 없어요.';
      ul.append(li);
    }
    for (const g of games) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.className = 'sb-game';
      a.href = g.status === 'ongoing' ? `#/game/${g.id}` : `#/review/${g.id}`;
      a.dataset.id = g.id;
      const out = shortOutcome(g);
      a.innerHTML = `${gamePortrait(g)}<span class="sb-match"></span><span class="sb-result ${out.tone}"></span>`;
      a.querySelector('.sb-match').textContent = matchLabel(g);
      a.querySelector('.sb-result').textContent = out.text;
      a.title = `${formatDateTime(g.createdAt)}${g.termination ? ` · ${TERMINATION_LABEL[g.termination]}` : ''}`;
      li.append(a);
      ul.append(li);
    }
    renderActive();
  }

  /** 지금 화면에 맞는 항목을 표시한다 */
  function renderActive() {
    const hash = location.hash || '#/';
    $('[data-home]').classList.toggle('active', hash === '#/' || hash.startsWith('#/setup/'));
    const id = /^#\/(?:game|review)\/([^/]+)/.exec(hash)?.[1];
    for (const a of aside.querySelectorAll('.sb-game')) a.classList.toggle('active', a.dataset.id === id);
  }

  let refreshTimer = null;
  async function refresh() {
    try {
      games = await listGames();
    } catch (err) {
      console.error('기록을 불러오지 못했어요', err);
      games = [];
    }
    // 진행 중인 게임(하나뿐이다, game-start.js)은 맨 위에
    games.sort((a, b) => (b.status === 'ongoing') - (a.status === 'ongoing'));
    renderGames();
  }
  // 수마다 저장되므로 몰아서 한 번에 갱신한다
  const scheduleRefresh = () => {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(refresh, 150);
  };

  window.addEventListener('games-changed', scheduleRefresh);
  window.addEventListener('profile-changed', renderProfile);
  window.addEventListener('sync-changed', renderProfile);
  onPeopleChange(renderProfile); // 로비에 연결되면 손님 이름(Guest-xxxx)이 정해진다
  window.addEventListener('hashchange', () => {
    setOpen(false);
    renderActive();
  });

  renderProfile();
  refresh();
  return { refresh };
}
