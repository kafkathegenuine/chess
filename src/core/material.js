export const PIECE_VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const ORDER = ['p', 'n', 'b', 'r', 'q'];

/**
 * 판 위 기물 점수 차이 (백 - 흑). 승격한 기물도 반영된다.
 * @param {string} fen
 * @returns {number}
 */
export function materialBalance(fen) {
  let sum = 0;
  for (const ch of fen.split(' ')[0]) {
    const lower = ch.toLowerCase();
    if (!(lower in PIECE_VALUE)) continue;
    sum += ch === lower ? -PIECE_VALUE[lower] : PIECE_VALUE[lower];
  }
  return sum;
}

/**
 * 각 색이 잡은 상대 기물 종류 목록 (점수 낮은 순).
 * @param {Array<{ color: 'white'|'black', captured?: string }>} history
 * @returns {{ white: string[], black: string[] }}
 */
export function capturedPieces(history) {
  const out = { white: [], black: [] };
  for (const m of history) if (m.captured) out[m.color].push(m.captured);
  for (const k of ['white', 'black']) out[k].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  return out;
}
