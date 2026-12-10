import { describe, it, expect } from 'vitest';
import { moveAccuracy, terminalEval, withAnalysis } from '../../src/analysis/analysis-record.js';

const ev = (cp, best = null, depth = 16) => ({ cp, mate: null, best, pv: [], depth });
const history = [
  { san: 'e4', color: 'white', lan: 'e2e4' },
  { san: 'e5', color: 'black', lan: 'e7e5' },
];

describe('moveAccuracy', () => {
  it('is 100 for no loss and drops with the loss (Lichess curve)', () => {
    expect(moveAccuracy(0)).toBeCloseTo(100, 0);
    expect(moveAccuracy(10)).toBeCloseTo(63.5, 0);
    expect(moveAccuracy(100)).toBe(0);
    expect(moveAccuracy(-5)).toBeCloseTo(100, 0);
  });
});

describe('terminalEval', () => {
  it('scores finished positions and returns null for live ones', () => {
    expect(terminalEval('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3')).toMatchObject({ cp: -10000, best: null });
    expect(terminalEval('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).toMatchObject({ cp: 0 });
    expect(terminalEval('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toBeNull();
  });
});

describe('withAnalysis', () => {
  it('fills grades, state, depth and accuracy when every position is known', () => {
    const r = withAnalysis({ id: 'x', analysis: { state: 'none' } }, history, [ev(30, 'e2e4'), ev(30, 'e7e5'), ev(30, 'g1f3', 14)]);
    expect(r.grades).toEqual(['best', 'best']);
    expect(r.analysis).toEqual({ state: 'complete', depth: 14, engine: 'sf19-lite', accuracy: { white: 100, black: 100 } });
  });

  it('marks partial analysis and leaves accuracy empty', () => {
    const r = withAnalysis({ analysis: {} }, history, [ev(30, 'e2e4'), null, ev(30)]);
    expect(r.grades).toEqual([null, null]);
    expect(r.analysis.state).toBe('partial');
    expect(r.analysis.accuracy).toBeNull();
  });

  it('averages each side’s move accuracy', () => {
    // 백이 승률 10점쯤 잃고(e4 대신 다른 수), 흑은 손실 없음
    const r = withAnalysis({ analysis: {} }, [{ ...history[0], lan: 'a2a3' }, history[1]], [ev(0, 'e2e4'), ev(-112), ev(-112)]);
    expect(r.analysis.accuracy.white).toBeCloseTo(63.5, 0);
    expect(r.analysis.accuracy.black).toBeCloseTo(100, 0);
  });

  it('ignores depth 0 of finished positions and handles a game without moves', () => {
    const r = withAnalysis({ analysis: {} }, [], [ev(20)]);
    expect(r.analysis).toMatchObject({ state: 'complete', depth: 16, accuracy: null });
  });
});

describe('evalFromSearch', () => {
  it('keeps the second candidate when the engine gave two lines', async () => {
    const { evalFromSearch } = await import('../../src/analysis/analysis-record.js');
    const res = {
      bestmove: 'e2e4',
      lines: [
        { cp: 40, mate: null, pv: ['e2e4', 'e7e5'], depth: 16 },
        { cp: 10, mate: null, pv: ['d2d4'], depth: 16 },
      ],
    };
    expect(evalFromSearch(res)).toEqual({ cp: 40, mate: null, best: 'e2e4', pv: ['e2e4', 'e7e5'], depth: 16, second: { cp: 10, mate: null, move: 'd2d4' } });
    expect(evalFromSearch({ bestmove: 'e2e4', lines: [res.lines[0]] }).second).toBeUndefined();
    expect(evalFromSearch(null)).toBeNull();
  });
});
