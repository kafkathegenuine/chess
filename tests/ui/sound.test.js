import { describe, it, expect } from 'vitest';
import { moveSoundPlan } from '../../src/ui/sound.js';

describe('moveSoundPlan (착수 소리 재생 계획)', () => {
  it('보통 수는 녹음을 한 번', () => {
    expect(moveSoundPlan({ capture: false })).toEqual([{ at: 0, gain: 1 }]);
  });
  it('잡는 수는 작게 한 번(부딪힘) 뒤 조금 크게 한 번(내려놓음)', () => {
    const [a, b] = moveSoundPlan({ capture: true });
    expect(a.at).toBe(0);
    expect(a.gain).toBeLessThan(1);
    expect(b.at).toBeGreaterThan(0.03);
    expect(b.at).toBeLessThan(0.08);
    expect(b.gain).toBeGreaterThan(1);
  });
});
