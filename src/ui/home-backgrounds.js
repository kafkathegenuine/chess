import macThumb from '../assets/backgrounds/mac-thumb.webp?url';
import pastelThumb from '../assets/backgrounds/pastel-glass-thumb.webp?url';
import foldsThumb from '../assets/backgrounds/dark-folds-thumb.webp?url';
import warmThumb from '../assets/backgrounds/warm-light-thumb.webp?url';
import frierenNightThumb from '../assets/backgrounds/frieren-night-thumb.webp?url';
import forestPathThumb from '../assets/backgrounds/forest-path-thumb.webp?url';
import whiteCastleThumb from '../assets/backgrounds/white-castle-thumb.webp?url';
import cometNightThumb from '../assets/backgrounds/comet-night-thumb.webp?url';

/**
 * 홈 배경. 모양은 app.css의 .home[data-bg='…']가 정하고, 여기는 목록·이름·기본값만 둔다.
 * (리퀴드 글라스가 쓰는 같은 그림은 home3d/liquid-backdrop.js가 만든다.)
 * swatch: 고르기 팝업의 작은 미리보기(같은 배경을 줄인 것).
 * tone: 'dark'면 홈의 글자·로고·알약 아이콘을 밝게 바꾼다.
 * base: 배경 맨 위 대표색. 페이지 바탕색·theme-color로 써서 아이폰이 상태 표시줄 밑에 까는 흐림을 배경색에 맞춘다.
 * 사진: 맥 테마와 뒤의 네 장은 사용자가 준 그림, 파스텔·블랙 실크·앰버는 Unsplash License(무료) — 출처는 assets/backgrounds/CREDITS.md
 * 맥 테마의 id는 예전 이름(golden) 그대로 둔다: 저장된 설정이 그대로 따라온다.
 * price: 스타로 사야 쓸 수 있는 배경(stars.js). 없으면 기본.
 */
const BG_PRICE = 5;
export const HOME_BACKGROUNDS = [
  { id: 'white', name: '화이트', tone: 'light', base: '#ffffff', swatch: '#fff' },
  { id: 'fog', name: '스카이', tone: 'light', base: '#cfe0f2', swatch: 'radial-gradient(60% 50% at 50% 35%, #fff 0, transparent 70%), linear-gradient(180deg, #cfe0f2, #e9eef4 60%, #d6dde6)' },
  { id: 'golden', name: '맥 테마', tone: 'dark', base: '#191928', swatch: `url(${macThumb}) center / cover` },
  { id: 'pastel-glass', name: '파스텔', tone: 'light', base: '#f6e6dc', swatch: `url(${pastelThumb}) center / cover` },
  { id: 'folds', name: '블랙 실크', tone: 'dark', base: '#0c0c0b', swatch: `url(${foldsThumb}) center / cover` },
  { id: 'warm', name: '앰버', tone: 'dark', base: '#8a6a52', swatch: `url(${warmThumb}) center / cover` },
  { id: 'frieren-night', name: '프리렌 테마 1', tone: 'dark', base: '#38555d', swatch: `url(${frierenNightThumb}) center / cover`, price: BG_PRICE },
  { id: 'forest-path', name: '프리렌 테마 2', tone: 'dark', base: '#46613b', swatch: `url(${forestPathThumb}) center / cover`, price: BG_PRICE },
  { id: 'white-castle', name: '프리렌 테마 3', tone: 'light', base: '#e1e5e6', swatch: `url(${whiteCastleThumb}) center / cover`, price: BG_PRICE },
  { id: 'comet-night', name: '너의 이름은 1', tone: 'dark', base: '#1b314f', swatch: `url(${cometNightThumb}) center / cover`, price: BG_PRICE },
];

export const DEFAULT_HOME_BG = 'white';

/** 저장된 id → 배경. 모르는 값(뺀 배경 포함)이면 기본 배경 */
export function homeBackground(id) {
  return HOME_BACKGROUNDS.find((b) => b.id === id) ?? HOME_BACKGROUNDS.find((b) => b.id === DEFAULT_HOME_BG);
}
