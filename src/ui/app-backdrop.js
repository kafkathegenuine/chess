import { getPref } from '../prefs.js';
import { homeBackground } from './home-backgrounds.js';

/**
 * 홈 배경(prefs.homeBg, 프로필 > 설정 > 홈 배경)을 모든 화면에 깐다.
 * 화면 뒤에 늘 있는 배경 층 하나(#bg.app-bg, index.html)에 그린다. 홈은 그 위에 자기 바탕(.home[data-bg])과 유리를 따로 그린다.
 * 어두운 배경이면 body에 bg-dark를 달아 글자·네비게이션 바를 밝게 한다.
 * 참고: 아이폰 '홈 화면에 추가' 앱은 사파리와 저장 공간이 따로라, 사파리에서 고른 배경이 앱에는 없다(앱에서 다시 고른다).
 */
function current() {
  return homeBackground(getPref('homeBg'));
}

/** 지금 고른 배경을 배경 층·글자 톤·페이지 바탕색에 적용한다. 시작할 때와 배경을 바꿀 때(설정) 부른다 */
export function refreshBackdrop() {
  const bg = current();
  const layer = document.getElementById('bg');
  if (layer) layer.dataset.bg = bg.id;
  document.body.classList.toggle('bg-dark', bg.tone === 'dark');
  // 아이폰(특히 홈 화면 앱)은 상태 표시줄 밑에 페이지 바탕색·theme-color로 흐림을 깐다: 배경 대표색에 맞춰 티 안 나게.
  // html만 바꾸면 body의 흰 바탕(--bg)을 보고 흰 흐림을 까는 경우가 있어 body도 같이 칠한다(화면은 #bg가 덮는다)
  document.documentElement.style.backgroundColor = bg.base;
  document.body.style.backgroundColor = bg.base;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg.base);
}
