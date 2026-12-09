import { describe, it, expect } from 'vitest';
import { GameSession } from '../../src/core/game-session.js';
import { recordFromSession } from '../../src/core/record.js';
import { buildPositions } from '../../src/core/replay.js';

describe('buildPositions', () => {
  it('returns one position per ply plus the start', () => {
    const s = new GameSession();
    for (const [f, t] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) s.move(f, t);
    const { history, positions } = buildPositions(recordFromSession(s));
    expect(history.map((m) => m.san)).toEqual(['f3', 'e5', 'g4', 'Qh4#']);
    expect(positions).toHaveLength(5);
    expect(positions[0]).toEqual({
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      turn: 'white',
      inCheck: false,
      lastMove: null,
    });
    expect(positions[1].lastMove).toEqual(['f2', 'f3']);
    expect(positions[1].turn).toBe('black');
    expect(positions[4].inCheck).toBe(true);
    expect(positions[4].fen).toBe(s.fen);
    expect(history[3].captured).toBeUndefined();
  });

  it('starts from startFen', () => {
    const fen = '8/P7/8/8/8/8/8/k6K w - - 0 1';
    const s = new GameSession({ startFen: fen });
    s.move('a7', 'a8', 'q');
    const { positions } = buildPositions(recordFromSession(s));
    expect(positions[0].fen).toBe(fen);
    expect(positions[1].lastMove).toEqual(['a7', 'a8']);
  });
});
