import { describe, it, expect } from 'vitest';
import { hangingPieces, captureOf, uciToSan } from '../../src/analysis/tactics.js';

describe('hangingPieces', () => {
  it('finds an attacked piece with no defender', () => {
    // 1.e4 e5 2.Nf3: 흑 e5 폰을 나이트가 노리고 지키는 기물이 없다
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';
    expect(hangingPieces(fen, 'black')).toEqual([{ square: 'e5', type: 'p', reason: 'undefended' }]);
  });

  it('ignores a defended piece attacked by something more valuable', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
    expect(hangingPieces(fen, 'black')).toEqual([]);
  });

  it('flags a defended piece attacked by a cheaper one', () => {
    // 흑 폰 c6이 e4 폰이 지키는 백 퀸 d5를 노린다
    const fen = '4k3/8/2p5/3Q4/4P3/8/8/4K3 b - - 0 1';
    expect(hangingPieces(fen, 'white')).toEqual([{ square: 'd5', type: 'q', reason: 'cheaper' }]);
  });

  it('lists the most valuable piece first and never the king', () => {
    // 흑 룩 h1, 나이트 b7이 백 퀸 d5에 그냥 잡힌다 (서로 지키지 않음)
    const fen = '8/1n6/8/3Q4/8/k7/4K3/7r b - - 0 1';
    expect(hangingPieces(fen, 'black').map((p) => p.type)).toEqual(['r', 'n']);
  });
});

describe('captureOf / uciToSan', () => {
  const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 2';
  it('tells what a move captures', () => {
    expect(captureOf(fen, 'f3e5')).toBe('p');
    expect(captureOf(fen, 'b1c3')).toBeNull();
    expect(captureOf(fen, 'a1a8')).toBeNull(); // 둘 수 없는 수
  });
  it('turns UCI into SAN', () => {
    expect(uciToSan(fen, 'f3e5')).toBe('Nxe5');
    expect(uciToSan(fen, 'zz')).toBeNull();
  });
});

describe('hangingPieces with a king attacker', () => {
  it('does not count a king attacking a defended piece', () => {
    // 흑 킹 e5가 백 폰 d4를 노리지만 e3 폰이 지킨다
    const fen = '8/8/8/4k3/3P4/4P3/8/4K3 w - - 0 1';
    expect(hangingPieces(fen, 'white')).toEqual([]);
  });
});
