import { getPref } from '../prefs.js';
import { homeBackground } from './home-backgrounds.js';

/**
 * 화면 뒤에 깔리는 공용 배경 층(홈·프로필). 화면이 바뀌어도 이 층은 그대로라 홈↔프로필을 오갈 때
 * 배경이 흰색으로 깜빡이지 않는다. 어떤 배경인지는 prefs.homeBg(프로필 > 설정 > 홈 배경).
 * 어두운 배경이면 body에 bg-dark를 달아 글자·네비게이션 바를 밝게 한다.
 * 라우터는 옛 화면을 치우고 새 화면을 같은 순간에 그리므로, 끄고 켜는 사이에 화면이 그려지지 않는다.
 */
let el = null;
let shown = false;

function paint() {
  if (!el) {
    el = document.createElement('div');
    el.className = 'app-bg';
    el.setAttribute('aria-hidden', 'true');
    document.body.prepend(el);
  }
  const bg = shown ? homeBackground(getPref('homeBg')) : null;
  if (bg) el.dataset.bg = bg.id;
  else delete el.dataset.bg;
  document.body.classList.toggle('bg-dark', bg?.tone === 'dark');
}

/** 이 화면에서 배경을 보일지 */
export function showBackdrop(on) {
  shown = on;
  paint();
}

/** 고른 배경이 바뀌었을 때(설정) 보이는 중이면 바로 바꾼다 */
export function refreshBackdrop() {
  if (shown) paint();
}
