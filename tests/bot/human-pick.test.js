import { describe, it, expect } from 'vitest';
import { pickHumanMove } from '../../src/bot/human-pick.js';

// 백 차례 후보: 최선 e2e4(+30), 조금 손해 d2d4(+10), 큰 실수 g2g4(-300), 퀸 헌납 d1h5(-900)
const LINES = [
  { cp: 30, mate: null, pv: ['e2e4'] },
  { cp: 10, mate: null, pv: ['d2d4'] },
  { cp: -300, mate: null, pv: ['g2g4'] },
  { cp: -900, mate: null, pv: ['d1h5'] },
];
const seq = (...xs) => () => xs.shift();
const count = (style, n = 4000) => {
  let s = 1;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const c = {};
  for (let i = 0; i < n; i++) {
    const m = pickHumanMove(LINES, 'white', style, rnd).move;
    c[m] = (c[m] ?? 0) + 1;
  }
  return c;
};

describe('pickHumanMove', () => {
  it('mostly plays good moves, small losses sometimes', () => {
    const c = count({ temperature: 40, blunderRate: 0 });
    expect(c.e2e4).toBeGreaterThan(c.d2d4);
    expect(c.d2d4).toBeGreaterThan(0);
    expect(c.g2g4 ?? 0).toBeLessThan(10);
  });

  it('a big blunder comes only through blunderRate, and smaller blunders more often than huge ones', () => {
    const c = count({ temperature: 40, blunderRate: 0.3 });
    const blunders = (c.g2g4 ?? 0) + (c.d1h5 ?? 0);
    expect(blunders / 4000).toBeGreaterThan(0.25);
    expect(blunders / 4000).toBeLessThan(0.35);
    expect(c.g2g4).toBeGreaterThan(c.d1h5);
  });

  it('reads scores from black’s side when black is to move', () => {
    // 백 기준 점수라 흑에게는 -900이 가장 좋다
    const pick = pickHumanMove(LINES, 'black', { temperature: 1, blunderRate: 0 }, seq(0.5, 0.5));
    expect(pick.move).toBe('d1h5');
    expect(pick.loss).toBe(0);
  });

  it('prefers a quick mate over a slow one and over winning material', () => {
    const lines = [
      { cp: null, mate: 1, pv: ['h5f7'] },
      { cp: null, mate: 4, pv: ['d1d8'] },
      { cp: 900, mate: null, pv: ['a1a8'] },
    ];
    const pick = pickHumanMove(lines, 'white', { temperature: 1, blunderRate: 0 }, seq(0.5, 0.5));
    expect(pick.move).toBe('h5f7');
  });

  it('falls back to a normal move when no big blunder exists', () => {
    const lines = LINES.slice(0, 2);
    const pick = pickHumanMove(lines, 'white', { temperature: 40, blunderRate: 1 }, seq(0, 0.1));
    expect(pick.kind).toBe('normal');
  });

  it('returns null without candidates', () => {
    expect(pickHumanMove([], 'white', { temperature: 40, blunderRate: 0 })).toBeNull();
  });
});
