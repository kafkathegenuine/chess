/**
 * 내 프로필: 닉네임과 프로필 이미지. 브라우저(localStorage)에 저장한다.
 * avatar: { type: 'logo' } | { type: 'piece', role } | { type: 'photo', dataUrl }
 * 바뀌면 window에 'profile-changed' 이벤트를 보낸다. updatedAt: 마지막으로 바꾼 시각(기기 동기화용)
 */
const KEY = 'chess.profile';
export const NICKNAME_MAX = 12;
export const DEFAULT_PROFILE = { nickname: '나', avatar: { type: 'logo' } };

export function getProfile() {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!p) return { ...DEFAULT_PROFILE };
    return {
      nickname: cleanNickname(p.nickname) || DEFAULT_PROFILE.nickname,
      avatar: p.avatar ?? DEFAULT_PROFILE.avatar,
      ...(p.updatedAt ? { updatedAt: p.updatedAt } : {}),
    };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

/**
 * @param {{ nickname, avatar, updatedAt? }} profile
 * @param {{ source?: 'local'|'cloud' }} opts cloud: 다른 기기에서 받은 프로필(updatedAt을 그대로 둔다)
 */
export function setProfile(profile, { source = 'local' } = {}) {
  const next = {
    nickname: cleanNickname(profile.nickname) || DEFAULT_PROFILE.nickname,
    avatar: profile.avatar ?? DEFAULT_PROFILE.avatar,
    updatedAt: source === 'cloud' && profile.updatedAt ? profile.updatedAt : new Date().toISOString(),
  };
  localStorage.setItem(KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent('profile-changed', { detail: { source } }));
  return next;
}

/**
 * 이 기기의 프로필이 어느 계정의 것인지(로그인한 계정 id). 손님이 바꾼 프로필이면 null.
 * 로그인하면 계정 프로필이 이기고(cloud-sync.js), 로그아웃하면 손님 기본값으로 돌아간다.
 */
const OWNER_KEY = 'chess.profileOwner';
export const getProfileOwner = () => localStorage.getItem(OWNER_KEY) || null;
/** 한 번도 정해진 적이 없는지(이 기능 전에 로그인했던 기기) */
export const profileOwnerUnknown = () => localStorage.getItem(OWNER_KEY) === null;
export function setProfileOwner(userId) {
  localStorage.setItem(OWNER_KEY, userId ?? '');
}

/** 로그아웃: 손님 기본값(닉네임 없음, 기본 그림)으로 되돌린다. 서버로 보내지 않는다 */
export function resetProfile() {
  localStorage.removeItem(KEY);
  setProfileOwner(null);
  window.dispatchEvent(new CustomEvent('profile-changed', { detail: { source: 'cloud' } }));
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
