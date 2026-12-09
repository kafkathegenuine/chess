import { evalToWhiteWin } from './winrate.js';

/**
 * 수 등급: 수를 둔 쪽의 승률(0~100)이 얼마나 떨어졌는지로 정한다 (design.md 4장, 시작값).
 * 이기고 있는 국면은 승률이 100 근처에 몰려 있어서, 이겨도 되는 수가 블런더가 되는 일은 저절로 없다.
 */
export const GRADES = ['best', 'good', 'inaccuracy', 'mistake', 'blunder'];
export const GRADE_LABEL = { best: '최선', good: '좋음', inaccuracy: '부정확', mistake: '실수', blunder: '블런더' };

/** @returns {number} color 쪽의 승률 0~100 */
export function winFor(ev, color) {
  const w = evalToWhiteWin(ev);
  return color === 'white' ? w : 100 - w;
}

/**
 * @param {{ before: { cp, mate, best }|null, after: { cp, mate }|null, mover: 'white'|'black', played: string }} p
 *   before.best·played는 UCI("e2e4")
 * @returns {'best'|'good'|'inaccuracy'|'mistake'|'blunder'|null} 평가가 없으면 null
 */
export function classifyMove({ before, after, mover, played }) {
  if (!before || !after) return null;
  if (before.best && before.best === played) return 'best';
  const loss = winFor(before, mover) - winFor(after, mover); // 승률 점수
  if (loss <= 2) return 'best';
  if (loss < 5) return 'good';
  if (loss < 10) return 'inaccuracy';
  if (loss < 15) return 'mistake';
  return 'blunder';
}
