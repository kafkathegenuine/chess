import { describe, it, expect } from 'vitest';
import { winPercent, evalToWhiteWin, formatEval } from '../../src/analysis/winrate.js';

describe('winPercent', () => {
  it('is 50 at 0 cp', () => {
    expect(winPercent(0)).toBeCloseTo(50, 5);
  });
  it('follows the Lichess curve', () => {
    expect(winPercent(100)).toBeCloseTo(59.1, 1);
    expect(winPercent(-100)).toBeCloseTo(40.9, 1);
    expect(winPercent(1000)).toBeGreaterThan(97);
  });
});

describe('evalToWhiteWin', () => {
  it('uses cp when there is no mate', () => {
    expect(evalToWhiteWin({ cp: 0, mate: null })).toBeCloseTo(50, 5);
  });
  it('maps mate to 100 or 0', () => {
    expect(evalToWhiteWin({ cp: null, mate: 3 })).toBe(100);
    expect(evalToWhiteWin({ cp: null, mate: -2 })).toBe(0);
  });
});

describe('formatEval', () => {
  it('shows pawns with one decimal, no sign', () => {
    expect(formatEval({ cp: 123, mate: null })).toBe('1.2');
    expect(formatEval({ cp: -250, mate: null })).toBe('2.5');
    expect(formatEval({ cp: 0, mate: null })).toBe('0.0');
  });
  it('shows mate as M<n>', () => {
    expect(formatEval({ cp: null, mate: 3 })).toBe('M3');
    expect(formatEval({ cp: null, mate: -5 })).toBe('M5');
  });
});
