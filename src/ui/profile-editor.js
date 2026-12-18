import { getProfile, setProfile, photoToAvatar, NICKNAME_MAX, cleanNickname, DEFAULT_PROFILE } from '../profile.js';
import { getSelfId, publicName, onPeopleChange } from '../net/lobby.js';
import { AVATAR_PRESETS, avatarPortrait } from './portrait.js';
import { icon, googleIcon } from './icons.js';
import { cloudEnabled, signInWithGoogle, signOut } from '../net/cloud.js';
import { getSyncState } from '../net/cloud-sync.js';
import { showToast } from './toast.js';
import { syncLabel } from './sync-label.js';

const sameAvatar = (a, b) =>
  a?.type === b?.type && (a.type !== 'piece' || a.role === b.role) && (a.type !== 'photo' || a.dataUrl === b.dataUrl);

/**
 * 프로필 설정 화면(#/profile/edit)의 내용: 큰 그림과 '사진 변경', 그림 고르기 칸, 닉네임 한 줄,
 * 그 아래 계정(손님이면 구글로 로그인 버튼, 로그인했으면 구글 계정·동기화 카드와 로그아웃).
 * 그림을 누르면 바로 저장하고, 닉네임은 Enter나 입력칸을 벗어날 때 저장한다.
 * 닉네임을 비우면 손님 이름(Guest-xxxx)으로 돌아간다. 동기화가 꺼진 빌드에서는 계정 부분이 없다.
 * @param {HTMLElement} host
 * @returns {() => void} 해제
 */
export function mountProfileEditor(host) {
  const root = document.createElement('div');
  root.className = 'profile-editor';
  root.innerHTML = `
    <div class="pf-edit-hero"><div class="profile-preview" data-preview></div><button type="button" class="pf-link" data-photo>사진 변경</button></div>
    <div class="pf-card avatar-choices" role="radiogroup" aria-label="프로필 이미지" data-choices></div>
    <label class="pf-card pf-field"><span>닉네임</span><input type="text" class="profile-nick" maxlength="${NICKNAME_MAX}" autocomplete="off" spellcheck="false" data-nickname /></label>
    <div data-account></div>
    <input type="file" accept="image/*" hidden data-file />`;
  host.append(root);
  const $ = (sel) => root.querySelector(sel);
  const nick = $('[data-nickname]');
  let photo = getProfile().avatar.type === 'photo' ? getProfile().avatar : null; // 올린 사진은 다른 걸 골라도 선택지로 남긴다

  function save(patch) {
    try {
      setProfile({ ...getProfile(), ...patch }); // profile-changed로 다시 그린다
    } catch (err) {
      console.error(err);
      showToast('저장하지 못했어요.');
    }
  }

  function renderNick() {
    if (document.activeElement === nick) return; // 고치는 중이면 건드리지 않는다
    const n = getProfile().nickname;
    nick.value = n === DEFAULT_PROFILE.nickname ? '' : n;
    nick.placeholder = publicName('', getSelfId() ?? '');
  }

  function renderChoices() {
    const avatar = getProfile().avatar;
    $('[data-preview]').innerHTML = avatarPortrait(avatar);
    const wrap = $('[data-choices]');
    wrap.replaceChildren();
    const options = photo ? [...AVATAR_PRESETS, photo] : AVATAR_PRESETS;
    for (const opt of options) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'avatar-choice';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(sameAvatar(opt, avatar)));
      b.setAttribute('aria-label', opt.type === 'photo' ? '올린 사진' : opt.type === 'logo' ? '로고' : opt.role);
      b.innerHTML = avatarPortrait(opt);
      b.addEventListener('click', () => save({ avatar: opt }));
      wrap.append(b);
    }
    const up = document.createElement('button');
    up.type = 'button';
    up.className = 'avatar-choice upload';
    up.title = '사진 올리기';
    up.setAttribute('aria-label', '사진 올리기');
    up.innerHTML = icon('upload');
    up.addEventListener('click', () => $('[data-file]').click());
    wrap.append(up);
  }

  $('[data-photo]').addEventListener('click', () => $('[data-file]').click());
  $('[data-file]').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      photo = await photoToAvatar(file);
      save({ avatar: photo });
    } catch (err) {
      console.error(err);
      showToast('이 사진은 쓸 수 없어요.');
    }
  });

  const commitNick = () => {
    const next = cleanNickname(nick.value) || DEFAULT_PROFILE.nickname;
    if (next !== getProfile().nickname) save({ nickname: next });
  };
  nick.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') nick.blur();
    if (e.key === 'Escape') {
      // 고치기 전 값으로 되돌리고 나간다(blur에서 바뀐 게 없으니 저장하지 않는다)
      const n = getProfile().nickname;
      nick.value = n === DEFAULT_PROFILE.nickname ? '' : n;
      nick.blur();
    }
  });
  nick.addEventListener('blur', commitNick);

  // ----- 계정: 손님이면 구글로 로그인, 로그인했으면 계정·동기화와 로그아웃 -----
  function renderAccount() {
    const box = $('[data-account]');
    box.replaceChildren();
    if (!cloudEnabled) return;
    const { user, status, lastSyncAt } = getSyncState();
    if (!user) {
      const login = document.createElement('button');
      login.type = 'button';
      login.className = 'pf-google';
      login.innerHTML = `${googleIcon(20)}<span>구글로 로그인</span>`;
      login.addEventListener('click', async () => {
        login.disabled = true;
        try {
          await signInWithGoogle(); // 구글 화면으로 넘어간다
        } catch (err) {
          console.error(err);
          showToast('로그인 화면을 열지 못했어요. 잠시 뒤에 다시 해 주세요.');
          login.disabled = false;
        }
      });
      box.append(login);
      return;
    }
    const card = document.createElement('div');
    card.className = 'pf-card';
    card.innerHTML = `
      <div class="pf-row pf-static"><span class="pf-ic">${googleIcon(20)}</span><span class="pf-label">구글 계정<small></small></span></div>
      <div class="pf-row pf-static"><span class="pf-ic">${icon('sync')}</span><span class="pf-label">동기화</span><span class="pf-val"></span></div>`;
    card.querySelector('small').textContent = user.email ?? '';
    card.querySelector('.pf-val').textContent = syncLabel({ status, lastSyncAt });
    const outCard = document.createElement('div');
    outCard.className = 'pf-card';
    outCard.innerHTML = `<button type="button" class="pf-row danger"><span class="pf-ic">${icon('logout')}</span><span class="pf-label">로그아웃</span></button>`;
    const out = outCard.querySelector('button');
    out.addEventListener('click', async () => {
      out.disabled = true;
      await signOut().catch(() => {});
      showToast('로그아웃했어요.');
    });
    box.append(card, outCard);
  }
  window.addEventListener('sync-changed', renderAccount);
  renderAccount();

  const render = () => {
    renderNick();
    renderChoices();
  };
  window.addEventListener('profile-changed', render);
  const offPeople = onPeopleChange(renderNick); // 로비에 연결되면 손님 이름(Guest-xxxx)이 정해진다
  render();

  return () => {
    offPeople();
    window.removeEventListener('profile-changed', render);
    window.removeEventListener('sync-changed', renderAccount);
    root.remove();
  };
}
