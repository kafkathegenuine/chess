/**
 * 평가값 ↔ 승률 (Lichess 공식). 모든 값은 백 기준.
 */

/** @param {number} cp 센티폰 @returns {number} 0~100 */
export function winPercent(cp) {
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

/** @param {{ cp: number|null, mate: number|null }} ev @returns {number} 백의 승률 0~100 */
export function evalToWhiteWin(ev) {
  if (ev.mate != null) return ev.mate > 0 ? 100 : 0;
  return winPercent(ev.cp);
}

/** 평가 막대에 쓰는 짧은 표기: "1.2", "M3" (부호 없음, 유리한 쪽 끝에 표시) */
export function formatEval(ev) {
  if (ev.mate != null) return `M${Math.abs(ev.mate)}`;
  return (Math.abs(ev.cp) / 100).toFixed(1);
}
