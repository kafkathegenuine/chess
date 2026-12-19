import { Chess } from 'chess.js';

/**
 * 게임이 끝난 국면에서 두 킹에 붙일 표시(board-view setEndMarks).
 * 이긴 쪽 킹 'won', 진 쪽 킹 'lost', 무승부면 둘 다 'draw'. 결과가 없으면(중단 등) 빈 배열.
 * @param {string} fen 마지막 국면
 * @param {string} result '1-0' | '0-1' | '1/2-1/2' | '*'
 * @returns {Array<{ square: string, kind: 'won'|'lost'|'draw' }>}
 */
export function endMarksFor(fen, result) {
  if (!['1-0', '0-1', '1/2-1/2'].includes(result)) return [];
  const kings = {};
  for (const row of new Chess(fen).board()) for (const p of row) if (p?.type === 'k') kings[p.color] = p.square;
  if (!kings.w || !kings.b) return [];
  if (result === '1/2-1/2') return [{ square: kings.w, kind: 'draw' }, { square: kings.b, kind: 'draw' }];
  const whiteWon = result === '1-0';
  return [
    { square: kings.w, kind: whiteWon ? 'won' : 'lost' },
    { square: kings.b, kind: whiteWon ? 'lost' : 'won' },
  ];
}
