import { describe, it, expect } from 'vitest';
import { soundRecipe } from '../../src/ui/sound.js';

describe('soundRecipe (착수 소리 설계)', () => {
  it('보통 수: 한 번의 짧고 또렷한 딱(울림은 0.06초 안에 사라지고, 몸통은 높은 나무 소리)', () => {
    const hits = soundRecipe({ capture: false });
    expect(hits).toHaveLength(1);
    const [h] = hits;
    expect(h.at).toBe(0);
    expect(h.click.decay).toBeLessThanOrEqual(0.015);
    expect(h.body.every((b) => b.decay <= 0.06)).toBe(true);
    expect(h.body[0].freq).toBeGreaterThanOrEqual(600);
  });
  it('잡는 수: 두 번(치는 소리 뒤 내려놓는 소리), 더 크고 밝게', () => {
    const [a, b] = soundRecipe({ capture: true });
    const [n] = soundRecipe({ capture: false });
    expect(b.at).toBeGreaterThan(0.02);
    expect(b.at).toBeLessThan(0.07);
    expect(b.level).toBeGreaterThan(n.level);
    expect(a.click.freq).toBeGreaterThan(n.click.freq);
  });
});
