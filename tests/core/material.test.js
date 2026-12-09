import { describe, it, expect } from 'vitest';
import { capturedPieces, materialBalance } from '../../src/core/material.js';
import { GameSession } from '../../src/core/game-session.js';

describe('materialBalance', () => {
  it('is 0 at the start', () => {
    expect(materialBalance('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toBe(0);
  });

  it('is positive when white is ahead (white up a knight)', () => {
    expect(materialBalance('r1bqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toBe(3);
  });

  it('is negative when black is ahead (black up a rook and a pawn)', () => {
    expect(materialBalance('rnbqkbnr/pppppppp/8/8/8/8/1PPPPPPP/1NBQKBNR w Kkq - 0 1')).toBe(-6);
  });

  it('counts a promoted queen', () => {
    expect(materialBalance('4k3/8/8/8/8/8/8/Q3K3 w - - 0 1')).toBe(9);
  });
});

describe('capturedPieces', () => {
  it('lists what each side captured, sorted by value', () => {
    const s = new GameSession();
    // 1. e4 d5 2. exd5 Qxd5 3. Nc3 Qxa2 4. Rxa2
    for (const [f, t] of [['e2', 'e4'], ['d7', 'd5'], ['e4', 'd5'], ['d8', 'd5'], ['b1', 'c3'], ['d5', 'a2'], ['a1', 'a2']]) {
      s.move(f, t);
    }
    expect(capturedPieces(s.history)).toEqual({ white: ['p', 'q'], black: ['p', 'p'] });
  });

  it('counts en passant as a pawn capture', () => {
    const s = new GameSession({ startFen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1' });
    s.move('e5', 'd6');
    expect(capturedPieces(s.history)).toEqual({ white: ['p'], black: [] });
  });

  it('is empty with no captures', () => {
    expect(capturedPieces([])).toEqual({ white: [], black: [] });
  });
});
