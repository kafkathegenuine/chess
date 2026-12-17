import { getPref } from '../prefs.js';
import { homeBackground } from './home-backgrounds.js';

/**
 * 홈 배경(prefs.homeBg, 프로필 > 설정 > 홈 배경)을 홈 밖 화면(프로필)에도 깐다.
 * 화면마다 자기 안에 배경 층(.app-bg)을 하나 두고(createBackdropLayer), 홈은 자기 바탕(.home[data-bg])에 그린다.
 * 라우터가 옛 화면을 치우고 새 화면을 같은 순간에 그리므로 두 화면의 배경이 바뀌는 사이에 흰 바탕이 보이지 않는다.
 * 참고: 아이폰 '홈 화면에 추가' 앱은 사파리와 저장 공간이 따로라, 사파리에서 고른 배경이 앱에는 없다(앱에서 다시 고른다).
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
  const bg = current();
  document.body.classList.toggle('bg-dark', on && bg.tone === 'dark');
  // 아이폰(특히 홈 화면 앱)은 상태 표시줄 밑에 페이지 바탕색·theme-color로 흐림을 깐다: 배경 대표색에 맞춰 티 안 나게
  const color = on ? bg.base : '#ffffff';
  document.documentElement.style.backgroundColor = color;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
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
