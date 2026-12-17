import { cloudEnabled, signOut } from '../net/cloud.js';
import { getSyncState } from '../net/cloud-sync.js';
import { mountProfileEditor } from '../ui/profile-editor.js';
import { mountGameHistory } from '../ui/game-history.js';
import { mountSettingsPanel, mountDataPanel } from '../ui/settings-panel.js';
import { createBackdropLayer, setBackdropTone } from '../ui/app-backdrop.js';
import { showToast } from '../ui/toast.js';

const LICENSE_URL = 'https://creativecommons.org/licenses/by/4.0/';
const MODEL_URL = 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/ABeautifulGame';
const timeFmt = new Intl.DateTimeFormat('ko', { hour: '2-digit', minute: '2-digit', hour12: false });

const SECTIONS = [
  ['history', '대전 기록'],
  ['settings', '설정'],
  ['data', '데이터'],
  ['account', '계정'],
];

/**
 * 프로필 페이지: 머리(큰 그림·닉네임·그림 고르기·손님이면 구글 Login) 아래에
 * 왼쪽 목차(01 대전 기록 / 02 설정 / 03 데이터 / 04 계정)와 오른쪽 큰 제목 섹션.
 * 계정 섹션(메일·동기화·로그아웃)은 로그인했을 때만, 동기화가 꺼진 빌드에서는 늘 숨긴다.
 */
export function mount(container) {
  const root = document.createElement('main');
  root.className = 'profile-page';
  root.innerHTML = `
    <div class="pf-hero" data-me></div>
    <div class="pf-body">
      <nav class="pf-index" aria-label="프로필 목차">
        ${SECTIONS.map(([id, label], i) => `<a href="#pf-${id}" data-to="${id}"><span>${String(i + 1).padStart(2, '0')}</span>${label}</a>`).join('')}
      </nav>
      <div class="pf-main">
        <section class="pf-section" id="pf-history" data-history aria-labelledby="pf-history-h"><h2 id="pf-history-h">대전 기록 <span class="pf-count" data-count></span></h2></section>
        <section class="pf-section" id="pf-settings" data-settings aria-labelledby="pf-settings-h"><h2 id="pf-settings-h">설정</h2></section>
        <section class="pf-section" id="pf-data" data-data aria-labelledby="pf-data-h"><h2 id="pf-data-h">데이터</h2></section>
        <section class="pf-section" id="pf-account" data-account aria-labelledby="pf-account-h"><h2 id="pf-account-h">계정</h2><div data-account-body></div></section>
        <p class="pf-credits">3D 기물: <a href="${MODEL_URL}" target="_blank" rel="noopener">"A Beautiful Game"</a> — Khronos Group glTF Sample Assets, <a href="${LICENSE_URL}" target="_blank" rel="noopener">CC BY 4.0</a></p>
      </div>
    </div>`;
  container.append(root);
  const $ = (sel) => root.querySelector(sel);

  const offEditor = mountProfileEditor($('[data-me]'));
  const offHistory = mountGameHistory($('[data-history]'), {
    onCount: (n) => {
      $('[data-count]').textContent = n ? String(n) : '';
    },
  });
  mountSettingsPanel($('[data-settings]'));
  mountDataPanel($('[data-data]'));

  // ----- 목차: 누르면 그 섹션으로(해시 라우터는 건드리지 않는다), 보이는 섹션을 진하게 -----
  const links = [...root.querySelectorAll('.pf-index a')];
  for (const a of links) {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      root.querySelector(`#pf-${a.dataset.to}`).scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
  // 지금 섹션: 제목이 위 막대 아래(140px)를 지난 마지막 섹션. 맨 아래까지 내렸으면 보이는 마지막 섹션
  function markCurrent() {
    const shown = SECTIONS.map(([id]) => root.querySelector(`#pf-${id}`)).filter((el) => !el.hidden);
    const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    let cur = shown[0];
    for (const el of shown) {
      const top = el.getBoundingClientRect().top;
      if (top <= 140 || (atBottom && top < window.innerHeight)) cur = el;
    }
    for (const a of links) a.classList.toggle('on', `pf-${a.dataset.to}` === cur?.id);
  }
  window.addEventListener('scroll', markCurrent, { passive: true });
  window.addEventListener('resize', markCurrent);
  markCurrent();

  function renderAccount() {
    const account = $('[data-account]');
    const { user, status, lastSyncAt } = getSyncState();
    const show = cloudEnabled && Boolean(user);
    account.hidden = !show;
    root.querySelector('.pf-index [data-to="account"]').hidden = !show;
    const body = $('[data-account-body]');
    body.replaceChildren();
    if (!show) return;
    const row = (label, value) => {
      const r = document.createElement('div');
      r.className = 'set-row pf-static';
      const l = document.createElement('span');
      l.textContent = label;
      const v = document.createElement('span');
      v.className = 'set-act';
      v.textContent = value;
      r.append(l, v);
      return r;
    };
    const state =
      status === 'syncing' ? '맞추는 중' :
      status === 'error' ? '동기화하지 못했어요' :
      lastSyncAt ? `${timeFmt.format(lastSyncAt)}에 맞춤` : '동기화 켜짐';
    const out = document.createElement('button');
    out.type = 'button';
    out.className = 'set-row';
    out.innerHTML = '<span>로그아웃</span><span class="set-act">나가기</span>';
    out.addEventListener('click', async () => {
      out.disabled = true;
      await signOut().catch(() => {});
      showToast('로그아웃했어요.');
    });
    body.append(row('구글 계정', user.email ?? ''), row('동기화', state), out);
  }

  const onSync = () => {
    renderAccount();
    markCurrent();
  };
  window.addEventListener('sync-changed', onSync);
  renderAccount();
  document.body.classList.add('on-profile');
  root.prepend(createBackdropLayer()); // 홈과 같은 배경
  setBackdropTone(true);
  // [임시 진단] 배경 층이 그려지는지 화면 맨 아래에 적는다(아이폰 홈 화면 앱 문제). 원인을 찾으면 지운다
  const diagTimer = setTimeout(() => showBgDiagnosis(root), 800);

  return () => {
    window.removeEventListener('sync-changed', onSync);
    window.removeEventListener('scroll', markCurrent);
    window.removeEventListener('resize', markCurrent);
    document.body.classList.remove('on-profile');
    setBackdropTone(false);
    clearTimeout(diagTimer);
    offEditor();
    offHistory();
  };
}

/** [임시 진단] 배경 층의 상태를 프로필 맨 아래에 작은 글씨로 적는다 */
function showBgDiagnosis(root) {
  const layer = root.querySelector('.app-bg');
  if (!layer) return;
  const cs = getComputedStyle(layer);
  const r = layer.getBoundingClientRect();
  const name = (el) => (el ? `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''}` : '-');
  const stack = document.elementsFromPoint(innerWidth / 2, innerHeight / 2).slice(0, 6).map(name);
  const mode = ['standalone', 'minimal-ui', 'browser'].find((m) => matchMedia(`(display-mode: ${m})`).matches);
  const lines = [
    `mode=${mode} standalone=${navigator.standalone} homeBg=${localStorage.getItem('chess.homeBg')}`,
    `body=${document.body.className} ua=${navigator.userAgent.slice(-60)}`,
    `bg=${layer.dataset.bg} display=${cs.display} position=${cs.position} z=${cs.zIndex} opacity=${cs.opacity}`,
    `rect=${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)} view=${innerWidth}x${innerHeight}`,
    `image=${cs.backgroundImage.slice(0, 60)}`,
    `color=${cs.backgroundColor} bodyBg=${getComputedStyle(document.body).backgroundColor}`,
    `stack: ${stack.join(' > ')}`,
  ];
  const pre = document.createElement('pre');
  pre.className = 'pf-diag';
  pre.textContent = lines.join('\n');
  root.append(pre);
}
