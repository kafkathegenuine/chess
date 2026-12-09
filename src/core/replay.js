import { Chess } from 'chess.js';
import { movesFromPgn } from './record.js';
import { toMove } from './game-session.js';

/**
 * 복기용: 기록을 국면 목록으로 펼친다.
 * @returns {{ history: Array, positions: Array<{ fen, turn, inCheck, lastMove }> }}
 *   positions[i] = i수를 둔 뒤의 국면 (positions[0] = 시작 국면)
 */
export function buildPositions(record) {
  const moves = movesFromPgn(record.pgn);
  const start = new Chess(record.startFen ?? undefined);
  const positions = [
    { fen: start.fen(), turn: start.turn() === 'w' ? 'white' : 'black', inCheck: start.inCheck(), lastMove: null },
  ];
  for (const m of moves) {
    positions.push({
      fen: m.after,
      turn: m.color === 'w' ? 'black' : 'white',
      inCheck: /[+#]$/.test(m.san),
      lastMove: [m.from, m.to],
    });
  }
  return { history: moves.map(toMove), positions };
}
