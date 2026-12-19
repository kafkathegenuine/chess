import { describe, it, expect } from 'vitest';
import { BOT_LEVELS, getLevel, botAcceptsDraw } from '../../src/bot/levels.js';

describe('BOT_LEVELS', () => {
  it('has the six design levels in order', () => {
    expect(BOT_LEVELS.map((l) => l.elo)).toEqual([400, 800, 1200, 1600, 2000, 2400]);
  });

  it('gets steadily more accurate: fewer big blunders as the rating rises', () => {
    const rates = BOT_LEVELS.map((l) => l.blunderRate);
    expect([...rates].sort((a, b) => b - a)).toEqual(rates);
    for (const l of BOT_LEVELS) {
      expect(l.multipv).toBeGreaterThanOrEqual(8);
      expect(l.depth).toBeGreaterThan(0);
      expect(l.temperature).toBeGreaterThan(0);
    }
  });

  it('getLevel throws for unknown ratings', () => {
    expect(() => getLevel(1000)).toThrow();
  });
});

describe('botAcceptsDraw', () => {
  it('accepts when the bot is equal or worse (white POV eval)', () => {
    expect(botAcceptsDraw({ cp: 0, mate: null }, 'white')).toBe(true);
    expect(botAcceptsDraw({ cp: -40, mate: null }, 'white')).toBe(true);
    expect(botAcceptsDraw({ cp: 40, mate: null }, 'black')).toBe(true);
  });

  it('declines when the bot is better', () => {
    expect(botAcceptsDraw({ cp: 30, mate: null }, 'white')).toBe(false);
    expect(botAcceptsDraw({ cp: -30, mate: null }, 'black')).toBe(false);
  });

  it('handles mate scores', () => {
    expect(botAcceptsDraw({ cp: null, mate: 3 }, 'white')).toBe(false);
    expect(botAcceptsDraw({ cp: null, mate: 3 }, 'black')).toBe(true);
    expect(botAcceptsDraw({ cp: null, mate: -2 }, 'white')).toBe(true);
  });
});
