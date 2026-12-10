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

/**
 * 모든 화면 왼쪽의 사이드바: 이어하기·새 게임, 대전기록(최신순, 스크롤), 내 프로필.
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
      <a class="sb-item" data-resume>${icon('play')}<span>이어하기</span></a>
      <a class="sb-item" href="#/" data-new>${icon('plus')}<span>새 게임</span></a>
    </nav>
    <div class="sb-label">대전기록</div>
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
  let ongoingId = null;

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

  // ----- 프로필 -----
  const profileMenu = createMenu($('[data-profile]'), () => [
    { label: '프로필 수정', icon: 'user', onSelect: openProfileDialog },
    { label: '설정', icon: 'settings', onSelect: () => (setOpen(false), go('#/settings')) },
  ], { placement: 'up', align: 'left', label: '프로필과 설정', trigger: '', triggerClass: 'sb-me' });

  function renderProfile() {
    const p = getProfile();
    profileMenu.button.innerHTML = `${avatarPortrait(p.avatar)}<span class="sb-me-name"></span>`;
    profileMenu.button.querySelector('.sb-me-name').textContent = p.nickname;
    renderGames(); // 기록 줄의 닉네임도 바뀐다
  }

  // ----- 대전기록 -----
  function renderGames() {
    const nickname = getProfile().nickname;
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
      a.querySelector('.sb-match').textContent = matchLabel(g, nickname);
      a.querySelector('.sb-result').textContent = out.text;
      a.title = `${formatDateTime(g.createdAt)}${g.termination ? ` · ${TERMINATION_LABEL[g.termination]}` : ''}`;
      li.append(a);
      ul.append(li);
    }
    renderActive();
  }

  function renderResume() {
    const resume = $('[data-resume]');
    if (ongoingId) resume.setAttribute('href', `#/game/${ongoingId}`);
    else resume.removeAttribute('href');
    resume.classList.toggle('disabled', !ongoingId);
    resume.setAttribute('aria-disabled', String(!ongoingId));
  }

  /** 지금 화면에 맞는 항목을 표시한다 */
  function renderActive() {
    const hash = location.hash || '#/';
    $('[data-new]').classList.toggle('active', hash === '#/' || hash.startsWith('#/setup/'));
    $('[data-resume]').classList.toggle('active', Boolean(ongoingId) && hash === `#/game/${ongoingId}`);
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
    // 진행 중 게임은 하나만 둔다(game-start.js). 가장 최근 것을 이어한다
    ongoingId = games.find((g) => g.status === 'ongoing')?.id ?? null;
    renderResume();
    renderGames();
  }
  // 수마다 저장되므로 몰아서 한 번에 갱신한다
  const scheduleRefresh = () => {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(refresh, 150);
  };

  window.addEventListener('games-changed', scheduleRefresh);
  window.addEventListener('profile-changed', renderProfile);
  window.addEventListener('hashchange', () => {
    setOpen(false);
    renderActive();
  });

  renderProfile();
  refresh();
  return { refresh };
}
