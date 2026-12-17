import goldenThumb from '../assets/backgrounds/golden-dark-thumb.webp?url';
import pastelThumb from '../assets/backgrounds/pastel-glass-thumb.webp?url';
import foldsThumb from '../assets/backgrounds/dark-folds-thumb.webp?url';
import warmThumb from '../assets/backgrounds/warm-light-thumb.webp?url';

/**
 * 홈 배경. 모양은 app.css의 .home[data-bg='…']가 정하고, 여기는 목록·이름·기본값만 둔다.
 * (리퀴드 글라스가 쓰는 같은 그림은 home3d/liquid-backdrop.js가 만든다.)
 * swatch: 고르기 팝업의 작은 미리보기(같은 배경을 줄인 것).
 * tone: 'dark'면 홈의 글자·로고·알약 아이콘을 밝게 바꾼다.
 * 사진: 골든 다크는 사용자가 준 그림, 나머지 셋은 Unsplash License(무료) — 출처는 assets/backgrounds/CREDITS.md
 */
export const HOME_BACKGROUNDS = [
  { id: 'white', name: '화이트', tone: 'light', swatch: '#fff' },
  { id: 'fog', name: '안개 블루', tone: 'light', swatch: 'radial-gradient(60% 50% at 50% 35%, #fff 0, transparent 70%), linear-gradient(180deg, #cfe0f2, #e9eef4 60%, #d6dde6)' },
  { id: 'golden', name: '골든 다크', tone: 'dark', swatch: `url(${goldenThumb}) center / cover` },
  { id: 'pastel-glass', name: '파스텔 글라스', tone: 'light', swatch: `url(${pastelThumb}) center / cover` },
  { id: 'folds', name: '다크 폴드', tone: 'dark', swatch: `url(${foldsThumb}) center / cover` },
  { id: 'warm', name: '웜 라이트', tone: 'dark', swatch: `url(${warmThumb}) center / cover` },
];

export const DEFAULT_HOME_BG = 'white';

/** 저장된 id → 배경. 모르는 값(뺀 배경 포함)이면 기본 배경 */
export function homeBackground(id) {
  return HOME_BACKGROUNDS.find((b) => b.id === id) ?? HOME_BACKGROUNDS.find((b) => b.id === DEFAULT_HOME_BG);
}
