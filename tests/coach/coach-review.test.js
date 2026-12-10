import { describe, it, expect } from 'vitest';
import { GameSession } from '../../src/core/game-session.js';
import { evalOrder, gradesFor, lastMyMove, feedbackFor } from '../../src/coach/coach-review.js';

function game(sans, opts) {
  const s = new GameSession(opts);
  for (const m of sans) {
    const c = s.legalMoves().find((x) => toSan(s, x) === m);
    s.move(c.from, c.to, c.promotion);
  }
  return s;
}
// SAN 비교용: 수를 두어 보고 되돌린다
function toSan(s, m) {
  const r = s.move(m.from, m.to, m.promotion);
  s.undo();
  return r?.san;
}

describe('lastMyMove', () => {
  it('finds the index of my latest move', () => {
    const s = game(['e4', 'e5', 'Nf3'], { mode: 'coach', myColor: 'black' });
    expect(lastMyMove(s.history, 'black')).toBe(1);
    expect(lastMyMove(s.history, 'white')).toBe(2);
    expect(lastMyMove([], 'white')).toBe(-1);
  });
});

describe('evalOrder', () => {
  it('puts the positions around my last move first, then the current one, then the rest from the end', () => {
    // 국면 0..4, 나는 백: 내 마지막 수는 2번(Nf3) → 국면 2, 3 먼저, 그다음 현재(4), 나머지 1, 0
    const s = game(['e4', 'e5', 'Nf3', 'Nc6'], { mode: 'coach', myColor: 'white' });
    const f = s.fens;
    expect(evalOrder(s.fens, s.history, 'white')).toEqual([f[2], f[3], f[4], f[1], f[0]]);
  });

  it('starts with the current position before my first move', () => {
    const s = game([], { mode: 'coach', myColor: 'white' });
    expect(evalOrder(s.fens, s.history, 'white')).toEqual([s.fens[0]]);
  });
});

describe('gradesFor / feedbackFor', () => {
  const s = game(['e4', 'e5', 'Nf3', 'a6', 'a3'], { mode: 'coach', myColor: 'white' });
  const f = s.fens;
  const evals = new Map([
    [f[0], { cp: 30, mate: null, best: 'e2e4' }],
    [f[1], { cp: 25, mate: null, best: 'e7e5' }],
    [f[2], { cp: 30, mate: null, best: 'g1f3' }],
    [f[3], { cp: 30, mate: null, best: 'b8c6' }],
    [f[4], { cp: 150, mate: null, best: 'f3e5' }],
    [f[5], { cp: 20, mate: null, best: 'g8f6' }],
  ]);
  const get = (fen) => evals.get(fen) ?? null;

  it('grades every move whose two positions are known', () => {
    // 흑의 a6가 실수였는데 백 a3로 이득을 돌려줬다: 놓친 수
    expect(gradesFor(f, s.history, get)).toEqual(['best', 'best', 'best', 'mistake', 'miss']);
    expect(gradesFor(f, s.history, (fen) => (fen === f[5] ? null : get(fen))).at(-1)).toBeNull();
  });

  it('builds the coach card for a move', () => {
    expect(feedbackFor(4, f, s.history, get)).toEqual({
      ply: 4,
      san: 'a3',
      grade: 'miss',
      text: '상대의 실수를 살릴 기회를 놓쳤어요. 더 좋은 수: Nxe5',
      best: 'f3e5',
    });
    expect(feedbackFor(4, f, s.history, (fen) => (fen === f[5] ? null : get(fen)))).toEqual({ ply: 4, san: 'a3', grade: null });
  });
});
