import { describe, it, expect } from 'vitest';
import { judgeRetry } from '../../src/analysis/retry-judge.js';

const before = { cp: 100, mate: null, best: 'e2e4' };

describe('judgeRetry', () => {
  it('실제로 둔 수는 same', () => {
    expect(judgeRetry({ before, after: { cp: -300 }, mover: 'white', played: 'f2f3', original: 'f2f3' }).verdict).toBe('same');
  });
  it('엔진 최선과 같으면 평가 없이도 correct', () => {
    expect(judgeRetry({ before, after: null, mover: 'white', played: 'e2e4', original: 'f2f3' }).verdict).toBe('correct');
  });
  it('승급은 칸만 같으면 correct', () => {
    const b = { cp: 500, best: 'a7a8n' };
    expect(judgeRetry({ before: b, after: null, mover: 'white', played: 'a7a8q', original: 'b2b3' }).verdict).toBe('correct');
  });
  it('승률을 거의 잃지 않으면 correct, 조금 잃으면 good', () => {
    expect(judgeRetry({ before, after: { cp: 95 }, mover: 'white', played: 'd2d4', original: 'f2f3' }).verdict).toBe('correct');
    expect(judgeRetry({ before, after: { cp: 65 }, mover: 'white', played: 'g1f3', original: 'f2f3' }).verdict).toBe('good');
  });
  it('많이 잃으면 wrong과 등급', () => {
    const r = judgeRetry({ before, after: { cp: -400 }, mover: 'white', played: 'g2g4', original: 'f2f3' });
    expect(r.verdict).toBe('wrong');
    expect(r.grade).toBe('blunder');
  });
  it('흑 기준으로도 판정', () => {
    const b = { cp: -100, best: 'e7e5' };
    expect(judgeRetry({ before: b, after: { cp: 300 }, mover: 'black', played: 'g7g5', original: 'f7f6' }).verdict).toBe('wrong');
  });
  it('평가가 없으면 null', () => {
    expect(judgeRetry({ before, after: null, mover: 'white', played: 'd2d4', original: 'f2f3' })).toBeNull();
  });
});
