import { getProfile, setProfile, photoToAvatar, NICKNAME_MAX, cleanNickname } from '../profile.js';
import { openModal, button } from './dialog.js';
import { AVATAR_PRESETS, avatarPortrait } from './portrait.js';
import { icon } from './icons.js';
import { showToast } from './toast.js';

const sameAvatar = (a, b) =>
  a?.type === b?.type && (a.type !== 'piece' || a.role === b.role) && (a.type !== 'photo' || a.dataUrl === b.dataUrl);

/** 프로필 수정: 프로필 이미지(기본 그림 또는 사진)와 닉네임 */
export function openProfileDialog() {
  const current = getProfile();
  let avatar = current.avatar;
  let photo = current.avatar.type === 'photo' ? current.avatar : null; // 올린 사진은 다른 걸 골라도 선택지로 남긴다

  return openModal((box, close) => {
    box.classList.add('profile-modal');
    box.innerHTML = `
      <h2>프로필 수정</h2>
      <div class="profile-preview" data-preview></div>
      <div class="avatar-choices" role="radiogroup" aria-label="프로필 이미지" data-choices></div>
      <label class="field">
        <span>닉네임</span>
        <input type="text" maxlength="${NICKNAME_MAX}" autocomplete="off" spellcheck="false" data-nickname />
      </label>
      <input type="file" accept="image/*" hidden data-file />
      <div class="modal-actions"></div>`;
    const $ = (sel) => box.querySelector(sel);
    const nick = $('[data-nickname]');
    nick.value = current.nickname;

    function renderChoices() {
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
        b.addEventListener('click', () => {
          avatar = opt;
          renderChoices();
        });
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

    $('[data-file]').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        photo = await photoToAvatar(file);
        avatar = photo;
        renderChoices();
      } catch (err) {
        console.error(err);
        showToast('이 사진은 쓸 수 없어요.');
      }
    });

    const save = () => {
      if (!cleanNickname(nick.value)) {
        nick.focus();
        return;
      }
      try {
        setProfile({ nickname: nick.value, avatar });
      } catch (err) {
        console.error(err);
        showToast('저장하지 못했어요.');
        return;
      }
      close(true);
    };
    nick.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') save();
    });

    const ok = button('저장', 'btn btn-primary', save);
    $('.modal-actions').append(button('취소', 'btn', () => close(false)), ok);
    renderChoices();
    nick.dataset.autofocus = '';
  });
}
