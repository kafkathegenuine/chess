import { getPref } from '../prefs.js';
import { homeBackground } from './home-backgrounds.js';

/**
 * 홈 배경(prefs.homeBg, 프로필 > 설정 > 홈 배경)을 홈 밖 화면(프로필)에도 깐다.
 * 화면마다 자기 안에 배경 층(.app-bg)을 하나 두고(createBackdropLayer), 홈은 자기 바탕(.home[data-bg])에 그린다.
 * 예전엔 body 바로 아래 공용 층 하나를 썼는데, 아이폰 '홈 화면에 추가' 앱에서는 그 층이 그려지지 않았다
 * (사파리에선 보였다). 홈처럼 화면 안에 두는 구조로 바꿨다. 라우터가 옛 화면을 치우고 새 화면을 같은 순간에
 * 그리므로 두 화면의 배경이 바뀌는 사이에 흰 바탕이 보이지 않는다.
 * 어두운 배경이면 body에 bg-dark를 달아 글자·네비게이션 바를 밝게 한다(setBackdropTone).
 */
const layers = new Set();
let toned = false;

function current() {
  return homeBackground(getPref('homeBg'));
}

/** 화면 안에 깔 배경 층. 화면이 사라지면 함께 사라진다 */
export function createBackdropLayer() {
  const el = document.createElement('div');
  el.className = 'app-bg';
  el.setAttribute('aria-hidden', 'true');
  el.dataset.bg = current().id;
  layers.add(el);
  return el;
}

/** 이 화면이 홈 배경 위에 있는지(어두운 배경이면 글자를 밝게) */
export function setBackdropTone(on) {
  toned = on;
  document.body.classList.toggle('bg-dark', on && current().tone === 'dark');
}

/** 고른 배경이 바뀌었을 때(설정) 보이는 층과 글자 색을 바로 바꾼다 */
export function refreshBackdrop() {
  const id = current().id;
  for (const el of layers) {
    if (!el.isConnected) layers.delete(el);
    else el.dataset.bg = id;
  }
  setBackdropTone(toned);
}
