import { openModal, button } from './dialog.js';
import { showToast } from './toast.js';
import { sendLoginLink, signOut } from '../net/cloud.js';
import { getSyncState, syncNow } from '../net/cloud-sync.js';
import { looksLikeEmail } from '../net/cloud-merge.js';

const STATUS_TEXT = { syncing: '맞추는 중…', ok: '최신 상태', error: '동기화하지 못했어요', off: '' };

function timeText(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** 실패 메시지를 사람이 읽을 말로 */
function authError(err) {
  const msg = String(err?.message ?? '');
  if (/rate|too many|seconds/i.test(msg)) return '잠시 뒤에 다시 해 주세요. (메일은 짧은 시간에 여러 번 보낼 수 없어요)';
  if (/fetch|network/i.test(msg)) return '서버에 연결하지 못했어요.';
  return '실패했어요. 잠시 뒤에 다시 해 주세요.';
}

/** 기기 동기화: 로그인(메일 링크) 또는 상태·로그아웃. 링크로 로그인되면(다른 탭이어도) 바로 상태 화면으로 바뀐다 */
export function openSyncDialog() {
  return openModal((box, close) => {
    box.classList.add('sync-modal');
    let email = '';

    const onState = () => (getSyncState().user ? renderSignedIn() : null);
    window.addEventListener('sync-changed', onState);
    const done = (v) => {
      window.removeEventListener('sync-changed', onState);
      close(v);
    };

    function renderSignedIn() {
      const s = getSyncState();
      const when = s.lastSyncAt ? ` · ${timeText(s.lastSyncAt)}` : '';
      box.innerHTML = `
        <h2>기기 동기화</h2>
        <p>같은 이메일로 로그인한 기기끼리 대전 기록과 프로필이 맞춰져요.</p>
        <div class="sync-account">
          <strong data-email></strong>
          <span class="sync-status ${s.status}">${STATUS_TEXT[s.status] ?? ''}${s.status === 'ok' ? when : ''}</span>
        </div>
        <div class="modal-actions"></div>`;
      box.querySelector('[data-email]').textContent = s.user.email ?? '';
      const actions = box.querySelector('.modal-actions');
      actions.append(
        button('로그아웃', 'btn btn-danger', async () => {
          await signOut().catch(() => {});
          showToast('로그아웃했어요. 이 기기의 기록은 그대로 남아요.');
          done(true);
        }),
        button('지금 동기화', 'btn', () => syncNow()),
        button('닫기', 'btn btn-primary', () => done(false)),
      );
    }

    function renderEmail() {
      box.innerHTML = `
        <h2>기기 동기화</h2>
        <p>이메일로 받은 링크로 로그인하면, 같은 이메일로 로그인한 기기끼리 대전 기록과 프로필이 맞춰져요. 기기마다 한 번만 하면 돼요.</p>
        <label class="field">
          <span>이메일</span>
          <input type="email" autocomplete="email" spellcheck="false" data-input />
        </label>
        <div class="modal-actions"></div>`;
      const input = box.querySelector('[data-input]');
      input.value = email;
      const send = async () => {
        if (!looksLikeEmail(input.value)) {
          input.focus();
          return;
        }
        email = input.value.trim();
        next.disabled = true;
        try {
          await sendLoginLink(email);
          renderSent();
        } catch (err) {
          console.error(err);
          showToast(authError(err));
          next.disabled = false;
        }
      };
      input.addEventListener('keydown', (e) => e.key === 'Enter' && send());
      const next = button('로그인 링크 받기', 'btn btn-primary', send);
      box.querySelector('.modal-actions').append(button('취소', 'btn', () => done(false)), next);
      input.focus();
    }

    function renderSent() {
      box.innerHTML = `
        <h2>메일을 확인해 주세요</h2>
        <p><b data-email></b>로 로그인 링크를 보냈어요. <b>이 기기에서</b> 메일을 열고 <b>Sign in</b>을 누르면 로그인돼요.</p>
        <p class="sync-hint">메일이 안 보이면 스팸함도 확인해 주세요. 링크는 잠시 뒤에 만료돼요.</p>
        <div class="modal-actions"></div>`;
      box.querySelector('[data-email]').textContent = email;
      box.querySelector('.modal-actions').append(
        button('이메일 다시 입력', 'btn', renderEmail),
        button('닫기', 'btn btn-primary', () => done(false)),
      );
    }

    if (getSyncState().user) renderSignedIn();
    else renderEmail();
  });
}
