import { describe, it, expect, vi } from 'vitest';
import { GameSession } from '../../src/core/game-session.js';

function play(session, moves) {
  for (const m of moves) {
    const r = session.move(m.slice(0, 2), m.slice(2, 4), m[4]);
    if (!r) throw new Error(`illegal in test: ${m}`);
  }
}

describe('GameSession', () => {
  it('starts in the initial position with white to move', () => {
    const s = new GameSession();
    expect(s.turn).toBe('white');
    expect(s.status).toBe('ongoing');
    expect(s.result).toBe('*');
    expect(s.termination).toBeNull();
    expect(s.history).toEqual([]);
    expect(s.lastMove).toBeNull();
    expect(s.mode).toBe('local');
    expect(typeof s.id).toBe('string');
  });

  it('legalDests lists destinations per square', () => {
    const s = new GameSession();
    const dests = s.legalDests();
    expect(dests.get('e2').sort()).toEqual(['e3', 'e4']);
    expect(dests.get('g1').sort()).toEqual(['f3', 'h3']);
    expect(dests.has('e7')).toBe(false);
  });

  it('legalMoves lists every legal move including each promotion piece', () => {
    expect(new GameSession().legalMoves()).toHaveLength(20);
    const p = new GameSession({ startFen: '8/P7/8/8/8/8/8/k6K w - - 0 1' });
    const promos = p.legalMoves().filter((m) => m.from === 'a7');
    expect(promos.map((m) => m.promotion).sort()).toEqual(['b', 'n', 'q', 'r']);
    expect(p.legalMoves().find((m) => m.from === 'h1')).toEqual({ from: 'h1', to: expect.any(String) });
  });

  it('legalMoves is empty after the game ends', () => {
    const s = new GameSession();
    s.agreeDraw();
    expect(s.legalMoves()).toEqual([]);
  });

  it('plays a legal move and rejects an illegal one', () => {
    const s = new GameSession();
    const m = s.move('e2', 'e4');
    expect(m.san).toBe('e4');
    expect(m.color).toBe('white');
    expect(s.turn).toBe('black');
    expect(s.lastMove).toEqual(['e2', 'e4']);
    expect(s.move('e4', 'e6')).toBeNull();
    expect(s.history).toHaveLength(1);
  });

  it('detects promotion and promotes to the chosen piece', () => {
    const s = new GameSession({ startFen: '8/P7/8/8/8/8/8/k6K w - - 0 1' });
    expect(s.isPromotion('a7', 'a8')).toBe(true);
    expect(s.isPromotion('h1', 'h2')).toBe(false);
    const m = s.move('a7', 'a8', 'n');
    expect(m.san).toBe('a8=N');
    expect(m.promotion).toBe('n');
  });

  it('ends with checkmate (fool\'s mate)', () => {
    const s = new GameSession();
    play(s, ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    expect(s.status).toBe('finished');
    expect(s.termination).toBe('checkmate');
    expect(s.result).toBe('0-1');
    expect(s.inCheck).toBe(true);
    expect(s.legalDests().size).toBe(0);
  });

  it('ends with stalemate', () => {
    const s = new GameSession({ startFen: 'k7/8/1Q6/8/8/8/8/7K w - - 0 1' });
    s.move('b6', 'c7');
    expect(s.termination).toBe('stalemate');
    expect(s.result).toBe('1/2-1/2');
  });

  it('ends with threefold repetition', () => {
    const s = new GameSession();
    play(s, ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8']);
    expect(s.termination).toBe('threefold');
    expect(s.result).toBe('1/2-1/2');
  });

  it('ends with insufficient material', () => {
    const s = new GameSession({ startFen: 'k7/8/8/8/8/8/1r6/K7 w - - 0 1' });
    s.move('a1', 'b2');
    expect(s.termination).toBe('insufficient');
    expect(s.result).toBe('1/2-1/2');
  });

  it('ends with the fifty-move rule', () => {
    const s = new GameSession({ startFen: 'k7/8/8/8/8/8/1R6/K7 w - - 99 80' });
    s.move('b2', 'c2');
    expect(s.termination).toBe('fifty-move');
    expect(s.result).toBe('1/2-1/2');
  });

  it('move after game over returns null', () => {
    const s = new GameSession();
    play(s, ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    expect(s.move('a2', 'a3')).toBeNull();
  });

  it('undo after checkmate reopens the game', () => {
    const s = new GameSession();
    play(s, ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    const undone = s.undo();
    expect(undone.san).toBe('Qh4#');
    expect(s.status).toBe('ongoing');
    expect(s.result).toBe('*');
    expect(s.termination).toBeNull();
    expect(s.turn).toBe('black');
    expect(s.lastMove).toEqual(['g2', 'g4']);
  });

  it('undo at start returns null', () => {
    const s = new GameSession();
    expect(s.undo()).toBeNull();
  });

  it('resign gives the win to the other side and blocks undo', () => {
    const s = new GameSession();
    s.move('e2', 'e4');
    s.resign('black');
    expect(s.status).toBe('finished');
    expect(s.termination).toBe('resign');
    expect(s.result).toBe('1-0');
    expect(s.undo()).toBeNull();
    expect(s.move('e7', 'e5')).toBeNull();
  });

  it('redo replays undone moves and is cleared by a new move', () => {
    const s = new GameSession();
    play(s, ['e2e4', 'e7e5', 'g1f3']);
    expect(s.canRedo).toBe(false);
    s.undo();
    s.undo();
    expect(s.canRedo).toBe(true);
    expect(s.redo().san).toBe('e5');
    expect(s.redo().san).toBe('Nf3');
    expect(s.redo()).toBeNull();
    s.undo();
    s.move('b1', 'c3');
    expect(s.canRedo).toBe(false);
    expect(s.redo()).toBeNull();
  });

  it('fens lists every position from the start', () => {
    const s = new GameSession();
    const start = s.fen;
    play(s, ['e2e4', 'e7e5']);
    expect(s.fens).toHaveLength(3);
    expect(s.fens[0]).toBe(start);
    expect(s.fens[2]).toBe(s.fen);
  });

  it('redo restores a checkmate', () => {
    const s = new GameSession();
    play(s, ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    s.undo();
    s.redo();
    expect(s.termination).toBe('checkmate');
  });

  it('takeBack and replay move several plies with one notification', () => {
    const s = new GameSession();
    play(s, ['e2e4', 'e7e5', 'g1f3']);
    const fn = vi.fn();
    s.on(fn);
    expect(s.takeBack(2)).toBe(2);
    expect(s.history.map((m) => m.san)).toEqual(['e4']);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(s.replay(5)).toBe(2);
    expect(s.history.length).toBe(3);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(s.takeBack(9)).toBe(3);
    expect(s.takeBack(1)).toBe(0);
    expect(fn).toHaveBeenCalledTimes(3); // 아무것도 못 했으면 알리지 않는다
  });

  it('redo is unavailable after an external end', () => {
    const s = new GameSession();
    play(s, ['e2e4', 'e7e5']);
    s.undo();
    s.resign('white');
    expect(s.canRedo).toBe(false);
    expect(s.redo()).toBeNull();
  });

  it('agreeDraw ends the game as a draw', () => {
    const s = new GameSession();
    s.agreeDraw();
    expect(s.termination).toBe('draw-agreed');
    expect(s.result).toBe('1/2-1/2');
  });

  it('resign and draw are ignored once finished', () => {
    const s = new GameSession();
    s.agreeDraw();
    s.resign('white');
    expect(s.termination).toBe('draw-agreed');
  });

  it('notifies listeners on change and supports unsubscribe', () => {
    const s = new GameSession();
    const fn = vi.fn();
    const off = s.on(fn);
    s.move('e2', 'e4');
    s.undo();
    expect(fn).toHaveBeenCalledTimes(2);
    expect(fn).toHaveBeenCalledWith(s);
    off();
    s.move('d2', 'd4');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('pgn includes moves and result', () => {
    const s = new GameSession();
    play(s, ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    expect(s.pgn()).toContain('1. f3 e5 2. g4 Qh4# 0-1');
  });

  it('pgn reflects a resignation result', () => {
    const s = new GameSession();
    s.move('e2', 'e4');
    s.resign('white');
    const pgn = s.pgn();
    expect(pgn).toContain('[Result "0-1"]');
    expect(pgn.trimEnd().endsWith('1. e4 0-1')).toBe(true);
  });
});
