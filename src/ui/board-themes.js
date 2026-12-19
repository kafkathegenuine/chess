import { getPref } from '../prefs.js';

// 질감 판 그림(8×8 전체가 한 장, Lichess 배포본). 출처는 src/assets/boards/CREDITS.md
const BOARD_IMAGES = import.meta.glob('../assets/boards/*.webp', { eager: true, query: '?url', import: 'default' });
const boardImage = (name) => BOARD_IMAGES[`../assets/boards/${name}.webp`];

/**
 * 보드 테마. 단색은 밝은 칸·어두운 칸 색, 질감은 판 그림(image)과 미리보기(thumb).
 * 질감 판의 light·dark는 그림에서 뽑은 대표색(승격 창 바탕 등 칸 색이 따로 필요한 곳에 쓴다).
 * last: 마지막 수 칸에 덮는 색(없으면 기본 노랑)
 * price: 스타로 사야 쓸 수 있는 판(stars.js). 단색은 기본, 질감 판은 3개.
 */
const TEXTURE_PRICE = 3;
const texture = (id, name, light, dark) => ({ id, name, light, dark, image: boardImage(id), thumb: boardImage(`${id}-thumb`), price: TEXTURE_PRICE });
export const BOARD_THEMES = [
  { id: 'mono', name: '연회색', light: '#f3f3f1', dark: '#c9c9c6', last: 'rgba(240, 196, 50, 0.45)' },
  { id: 'green', name: '초록', light: '#efe6d6', dark: '#8a9a6f' },
  { id: 'brown', name: '갈색', light: '#f0d9b5', dark: '#b58863' },
  { id: 'blue', name: '파랑', light: '#dee3e6', dark: '#8ca2ad' },
  { id: 'gray', name: '회색', light: '#e6e3dd', dark: '#9b978f' },
  { id: 'ink', name: '먹', light: '#d6d6d2', dark: '#5e5e5a' },
  texture('wood4', '나무', '#be9c65', '#875b35'),
  texture('olive', '올리브', '#ada795', '#847c69'),
  texture('marble', '대리석', '#7e9680', '#617961'),
  texture('metal', '금속', '#b1b1b1', '#7b7b7b'),
  texture('blue2', '푸른 결', '#8197ac', '#607689'),
];

/** 판 바탕(CSS background 값): 질감이면 그림, 단색이면 체크무늬 */
export function boardBackground(t) {
  if (t.image) return `url("${t.image}") 0 0 / 100% 100%`;
  return `repeating-conic-gradient(${t.dark} 0 25%, ${t.light} 0 50%) 0 0 / 25% 25%`;
}

/** 작은 미리보기(설정 목록)의 배경 값 */
export function boardSwatchBackground(t) {
  if (t.thumb) return `url("${t.thumb}") center / cover`;
  return `conic-gradient(${t.dark} 0 25%, ${t.light} 0 50%, ${t.dark} 0 75%, ${t.light} 0)`;
}

/** CSS 변수(--sq-light, --sq-dark, --board-bg)로 모든 보드에 적용한다 */
export function applyBoardTheme(id = getPref('boardTheme')) {
  const t = BOARD_THEMES.find((x) => x.id === id) ?? BOARD_THEMES[0];
  const root = document.documentElement.style;
  root.setProperty('--sq-light', t.light);
  root.setProperty('--sq-dark', t.dark);
  root.setProperty('--sq-last', t.last ?? 'rgba(250, 215, 110, 0.45)');
  root.setProperty('--board-bg', boardBackground(t));
  document.documentElement.classList.toggle('board-texture', Boolean(t.image)); // 좌표 글자를 무늬 위에서도 보이게
}
