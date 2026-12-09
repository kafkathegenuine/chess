import { describe, it, expect } from 'vitest';
import { classifyMove, winFor, GRADE_LABEL } from '../../src/analysis/classify.js';

// 백 승률 w(0~100)가 되는 센티폰 (winPercent의 역함수)
const cpFor = (w) => Math.round(-Math.log(2 / ((w - 50) / 50 + 1) - 1) / 0.00368208);
const ev = (cp, best = null) => ({ cp, mate: null, best });

describe('winFor', () => {
  it('turns a white-POV eval into the given side’s win chance', () => {
    expect(winFor(ev(0), 'white')).toBeCloseTo(50);
    expect(winFor(ev(300), 'black')).toBeCloseTo(100 - winFor(ev(300), 'white'));
    expect(winFor({ cp: null, mate: 2 }, 'white')).toBe(100);
    expect(winFor({ cp: null, mate: -2 }, 'white')).toBe(0);
  });
});

describe('classifyMove', () => {
  const grade = (lossWhite, played = 'a2a3') =>
    classifyMove({ before: ev(0, 'e2e4'), after: ev(cpFor(50 - lossWhite)), mover: 'white', played });

  it('grades by the mover’s win-chance loss', () => {
    expect(grade(1)).toBe('best');
    expect(grade(3)).toBe('good');
    expect(grade(7)).toBe('inaccuracy');
    expect(grade(12)).toBe('mistake');
    expect(grade(30)).toBe('blunder');
  });

  it('calls the engine’s own move best even if the later eval wobbles', () => {
    expect(grade(8, 'e2e4')).toBe('best');
  });

  it('measures loss from black’s side for black moves', () => {
    const g = classifyMove({ before: ev(0, 'e7e5'), after: ev(300), mover: 'black', played: 'f7f6' });
    expect(g).toBe('blunder');
    const ok = classifyMove({ before: ev(0, 'e7e5'), after: ev(-20), mover: 'black', played: 'c7c5' });
    expect(ok).toBe('best');
  });

  it('treats a missed mate that still wins easily as best or good', () => {
    const g = classifyMove({ before: { cp: null, mate: 3, best: 'd1d8' }, after: ev(1200), mover: 'white', played: 'h2h3' });
    expect(['best', 'good']).toContain(g);
  });

  it('returns null when an eval is missing', () => {
    expect(classifyMove({ before: null, after: ev(0), mover: 'white', played: 'e2e4' })).toBeNull();
    expect(classifyMove({ before: ev(0), after: null, mover: 'white', played: 'e2e4' })).toBeNull();
  });

  it('has a Korean label for every grade', () => {
    expect(GRADE_LABEL).toEqual({ best: '최선', good: '좋음', inaccuracy: '부정확', mistake: '실수', blunder: '블런더' });
  });
});
