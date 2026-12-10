/**
 * 내 프로필: 닉네임과 프로필 이미지. 브라우저(localStorage)에 저장한다.
 * avatar: { type: 'logo' } | { type: 'piece', role } | { type: 'photo', dataUrl }
 * 바뀌면 window에 'profile-changed' 이벤트를 보낸다.
 */
const KEY = 'chess.profile';
export const NICKNAME_MAX = 12;
export const DEFAULT_PROFILE = { nickname: '나', avatar: { type: 'logo' } };

export function getProfile() {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!p) return { ...DEFAULT_PROFILE };
    return { nickname: cleanNickname(p.nickname) || DEFAULT_PROFILE.nickname, avatar: p.avatar ?? DEFAULT_PROFILE.avatar };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export function setProfile(profile) {
  const next = { nickname: cleanNickname(profile.nickname) || DEFAULT_PROFILE.nickname, avatar: profile.avatar };
  localStorage.setItem(KEY, JSON.stringify(next));
  window.dispatchEvent(new Event('profile-changed'));
  return next;
}

/** 앞뒤 공백을 지우고 길이를 자른다 */
export function cleanNickname(text) {
  return String(text ?? '').trim().slice(0, NICKNAME_MAX);
}

/**
 * 올린 사진을 가운데 정사각형으로 잘라 작은 JPEG data URL로 만든다.
 * @param {File} file
 */
export async function photoToAvatar(file, size = 160) {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  canvas
    .getContext('2d')
    .drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
  bmp.close();
  return { type: 'photo', dataUrl: canvas.toDataURL('image/jpeg', 0.85) };
}
