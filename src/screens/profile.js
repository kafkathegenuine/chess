import { cloudEnabled, signInWithGoogle, signOut } from '../net/cloud.js';
import { getSyncState } from '../net/cloud-sync.js';
import { mountProfileEditor } from '../ui/profile-editor.js';
import { mountGameHistory } from '../ui/game-history.js';
import { mountSettingsPanel, mountDataPanel } from '../ui/settings-panel.js';
import { showToast } from '../ui/toast.js';

const LICENSE_URL = 'https://creativecommons.org/licenses/by/4.0/';
const MODEL_URL = 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/ABeautifulGame';
const timeFmt = new Intl.DateTimeFormat('ko', { hour: '2-digit', minute: '2-digit', hour12: false });

/**
 * 프로필 페이지: 내 프로필, 대전 기록, 설정, 계정·동기화, 만든 것들.
 * 손님이면 계정(구글 로그인)이 맨 위, 로그인했으면 계정은 설정 아래로 간다.
 * 동기화가 꺼진 빌드에서는 계정 섹션을 숨긴다.
 */
export function mount(container) {
  const root = document.createElement('main');
  root.className = 'profile-page';
  root.innerHTML = `
    <div class="profile-inner">
      <section class="pf-section" data-account aria-labelledby="pf-account"><h2 id="pf-account">계정</h2><div data-account-body></div></section>
      <section class="pf-section" data-me aria-labelledby="pf-me"><h2 id="pf-me">내 프로필</h2></section>
      <section class="pf-section" data-history aria-labelledby="pf-history"><h2 id="pf-history">대전 기록</h2></section>
      <section class="pf-section" data-settings aria-labelledby="pf-settings"><h2 id="pf-settings">설정</h2></section>
      <section class="pf-section pf-credits" data-credits aria-labelledby="pf-credits"><h2 id="pf-credits">만든 것들</h2>
        <p>3D 기물: <a href="${MODEL_URL}" target="_blank" rel="noopener">"A Beautiful Game"</a> — Khronos Group glTF Sample Assets, <a href="${LICENSE_URL}" target="_blank" rel="noopener">CC BY 4.0</a></p>
      </section>
    </div>`;
  container.append(root);
  const $ = (sel) => root.querySelector(sel);
  const inner = $('.profile-inner');

  const offEditor = mountProfileEditor($('[data-me]'));
  const offHistory = mountGameHistory($('[data-history]'));
  mountSettingsPanel($('[data-settings]'));
  mountDataPanel($('[data-settings]'));

  function renderAccount() {
    const account = $('[data-account]');
    const { user, status, lastSyncAt } = getSyncState();
    account.hidden = !cloudEnabled;
    // 손님이면 맨 위, 로그인했으면 설정 다음
    if (user) inner.insertBefore(account, $('[data-credits]'));
    else inner.prepend(account);

    const body = $('[data-account-body]');
    body.replaceChildren();
    if (!user) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pf-action';
      b.textContent = '구글로 로그인';
      b.addEventListener('click', async () => {
        b.disabled = true;
        try {
          await signInWithGoogle(); // 구글 화면으로 넘어간다
        } catch (err) {
          console.error(err);
          showToast('로그인 화면을 열지 못했어요. 잠시 뒤에 다시 해 주세요.');
          b.disabled = false;
        }
      });
      body.append(b);
      return;
    }
    const who = document.createElement('p');
    who.className = 'pf-line';
    who.textContent = user.email ?? '';
    const state = document.createElement('p');
    state.className = 'pf-line muted';
    state.textContent =
      status === 'syncing' ? '맞추는 중' :
      status === 'error' ? '동기화하지 못했어요' :
      lastSyncAt ? `${timeFmt.format(lastSyncAt)}에 맞춤` : '동기화 켜짐';
    const out = document.createElement('button');
    out.type = 'button';
    out.className = 'pf-action';
    out.textContent = '로그아웃';
    out.addEventListener('click', async () => {
      out.disabled = true;
      await signOut().catch(() => {});
      showToast('로그아웃했어요.');
    });
    body.append(who, state, out);
  }

  window.addEventListener('sync-changed', renderAccount);
  renderAccount();

  return () => {
    window.removeEventListener('sync-changed', renderAccount);
    offEditor();
    offHistory();
  };
}
