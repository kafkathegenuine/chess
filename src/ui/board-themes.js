import { getPref } from '../prefs.js';

/** 보드 색 테마: 밝은 칸·어두운 칸, last: 마지막 수 칸에 덮는 색(없으면 기본 노랑) */
export const BOARD_THEMES = [
  { id: 'mono', name: '연회색', light: '#f3f3f1', dark: '#c9c9c6', last: 'rgba(240, 196, 50, 0.45)' },
  { id: 'green', name: '초록', light: '#efe6d6', dark: '#8a9a6f' },
  { id: 'brown', name: '갈색', light: '#f0d9b5', dark: '#b58863' },
  { id: 'blue', name: '파랑', light: '#dee3e6', dark: '#8ca2ad' },
  { id: 'gray', name: '회색', light: '#e6e3dd', dark: '#9b978f' },
];

/** CSS 변수(--sq-light, --sq-dark)로 모든 보드에 적용한다 */
export function applyBoardTheme(id = getPref('boardTheme')) {
  const t = BOARD_THEMES.find((x) => x.id === id) ?? BOARD_THEMES[0];
  const root = document.documentElement.style;
  root.setProperty('--sq-light', t.light);
  root.setProperty('--sq-dark', t.dark);
  root.setProperty('--sq-last', t.last ?? 'rgba(250, 215, 110, 0.45)');
}
