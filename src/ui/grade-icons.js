import { GRADE_LABEL } from '../analysis/classify.js';

/**
 * 수 등급 아이콘: 등급 색 동그라미 안에 흰 기호. 체스 주석 기호(!!, !, ?!, ?, ??)를 바탕으로 한다.
 * 색은 CSS 변수 --grade-<등급>.
 */
const svg = (d) =>
  `<svg viewBox="0 0 16 16" aria-hidden="true">${d}</svg>`;

const GLYPH = {
  brilliant: '!!',
  great: '!',
  book: svg('<path d="M3 4.2c1.6-.6 3.3-.5 4.6.4v7.6c-1.3-.9-3-1-4.6-.4zM13 4.2c-1.6-.6-3.3-.5-4.6.4v7.6c1.3-.9 3-1 4.6-.4z" fill="currentColor"/>'),
  best: svg('<path d="M8 2.6l1.6 3.4 3.7.4-2.8 2.5.8 3.7L8 10.7l-3.3 1.9.8-3.7-2.8-2.5 3.7-.4z" fill="currentColor"/>'),
  excellent: svg('<path d="M3.6 8.4l2.6 2.6 6.2-6.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'),
  good: svg('<path d="M4.2 8.4l2.4 2.4 5.2-5.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>'),
  inaccuracy: '?!',
  mistake: '?',
  miss: svg('<path d="M5 5l6 6M11 5l-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
  blunder: '??',
};

/** 기보에 아이콘을 붙이는 등급(훌륭함·좋음은 글자만 둔다: 너무 많으면 눈에 안 띈다) */
export const ICON_IN_MOVES = new Set(['brilliant', 'great', 'book', 'best', 'inaccuracy', 'mistake', 'miss', 'blunder']);

/** @returns {string} 아이콘 HTML (스크린리더에는 등급 이름) */
export function gradeIcon(grade) {
  if (!GLYPH[grade]) return '';
  const g = GLYPH[grade];
  const text = g.startsWith('<') ? g : `<span>${g}</span>`;
  return `<span class="gi gi-${grade}" role="img" aria-label="${GRADE_LABEL[grade]}" title="${GRADE_LABEL[grade]}">${text}</span>`;
}
