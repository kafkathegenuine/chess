import { getSyncState } from '../net/cloud-sync.js';
import { getProfile, DEFAULT_PROFILE } from '../profile.js';
import { getSelfId, publicName, onPeopleChange } from '../net/lobby.js';
import { avatarPortrait } from '../ui/portrait.js';
import { icon } from '../ui/icons.js';
import { mountProfileEditor } from '../ui/profile-editor.js';
import { mountGameHistory } from '../ui/game-history.js';
import { mountSettingsCard, mountDataCard, mountThemeList } from '../ui/settings-panel.js';
import { refractGlass } from '../ui/glass-refraction.js';

const LICENSE_URL = 'https://creativecommons.org/licenses/by/4.0/';
const SOUND_URL = 'https://freesound.org/people/Imrius/sounds/792571/';
const MODEL_URL = 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/ABeautifulGame';

/** 하위 화면: 주소 #/profile/<page> → 제목 */
export const PROFILE_PAGES = { edit: '프로필 설정', background: '배경 테마', board: '보드 테마', license: '라이선스' };

const chev = `<span class="pf-chev">${icon('next', 18)}</span>`;

/**
 * 프로필 탭. 제목 없는 묶음 카드만 세로로 둔다(레퍼런스: iOS 설정형 목록).
 *  #/profile: 내 카드(그림·닉네임·로그인했으면 메일 ›) / 최근 대국 7건 / 테마·스위치 / 데이터 / 라이선스
 *  #/profile/edit · background · board · license: 왼쪽 위 뒤로 버튼이 있는 하위 화면
 */
export function mount(container, params = {}) {
  const page = PROFILE_PAGES[params.page] ? params.page : null;
  const root = document.createElement('main');
  root.className = `profile-page${page ? ' pf-sub' : ''}`;
  root.innerHTML = `<header class="pf-head">${page ? `<a class="pf-back" href="#/profile" aria-label="뒤로">${icon('back', 20)}</a>` : ''}<h1>${page ? PROFILE_PAGES[page] : '프로필'}</h1></header><div class="pf-body"></div>`;
  container.append(root);
  document.body.classList.add('on-profile'); // 배경은 맨 먼저: 아래가 그리다 실패해도 배경은 남게
  const body = root.querySelector('.pf-body');
  const card = (cls = '') => {
    const el = document.createElement('div');
    el.className = `pf-card ${cls}`.trim();
    body.append(el);
    return el;
  };
  const offs = [];

  // 카드·뒤로 버튼은 리퀴드 글라스(.glass + SVG 굴절). 로그인 상태에 따라 나중에 생기거나 바뀌는 카드도 있어서
  // 화면 안에 생기는 대로 걸고, 빠지면 거둔다
  const glasses = new Map();
  const glassify = () => {
    for (const el of root.querySelectorAll('.pf-card, .pf-back')) {
      if (glasses.has(el)) continue;
      el.classList.add('glass');
      glasses.set(el, refractGlass(el));
    }
    for (const [el, g] of glasses) {
      if (!root.contains(el)) {
        g.destroy();
        glasses.delete(el);
      }
    }
  };
  const glassWatch = new MutationObserver(glassify);
  glassWatch.observe(root, { childList: true, subtree: true });
  offs.push(() => {
    glassWatch.disconnect();
    for (const g of glasses.values()) g.destroy();
    glasses.clear();
  });

  if (page === 'edit') offs.push(mountProfileEditor(body));
  else if (page === 'background' || page === 'board') {
    const off = mountThemeList(card(), page);
    if (off) offs.push(off);
  }
  else if (page === 'license') {
    card().innerHTML = `
      <p class="pf-credit">3D 기물 <a href="${MODEL_URL}" target="_blank" rel="noopener">"A Beautiful Game"</a><small>Khronos Group glTF Sample Assets · <a href="${LICENSE_URL}" target="_blank" rel="noopener">CC BY 4.0</a></small></p>
      <p class="pf-credit">착수 소리 <a href="${SOUND_URL}" target="_blank" rel="noopener">"Chess pieces"</a><small>Imrius (Freesound) · <a href="${LICENSE_URL}" target="_blank" rel="noopener">CC BY 4.0</a> · 한 번 놓는 소리만 잘라 씀</small></p>`;
  } else {
    // ----- 내 카드 -----
    const me = document.createElement('a');
    me.className = 'pf-row pf-me';
    me.href = '#/profile/edit';
    card().append(me);
    const renderMe = () => {
      const { nickname, avatar } = getProfile();
      const name = nickname === DEFAULT_PROFILE.nickname ? publicName('', getSelfId() ?? '') : nickname;
      const email = getSyncState().user?.email ?? '';
      me.innerHTML = `${avatarPortrait(avatar)}<span class="pf-label"><b></b>${email ? '<small></small>' : ''}</span>${chev}`;
      me.querySelector('b').textContent = name;
      if (email) me.querySelector('small').textContent = email;
    };
    renderMe();
    window.addEventListener('profile-changed', renderMe);
    window.addEventListener('sync-changed', renderMe);
    const offPeople = onPeopleChange(renderMe); // 로비에 연결되면 손님 이름(Guest-xxxx)이 정해진다
    offs.push(() => {
      offPeople();
      window.removeEventListener('profile-changed', renderMe);
      window.removeEventListener('sync-changed', renderMe);
    });

    offs.push(mountGameHistory(card('pf-history')));
    mountSettingsCard(card());
    mountDataCard(card());
    const lic = document.createElement('a');
    lic.className = 'pf-row';
    lic.href = '#/profile/license';
    lic.innerHTML = `<span class="pf-ic">${icon('info')}</span><span class="pf-label">라이선스</span>${chev}`;
    card().append(lic);
  }

  glassify();

  return () => {
    document.body.classList.remove('on-profile');
    for (const off of offs) off();
  };
}
