import { describe, it, expect } from 'vitest';
import { BOT_LEVELS, getLevel, botAcceptsDraw } from '../../src/bot/levels.js';

describe('BOT_LEVELS', () => {
  it('has the six design levels in order', () => {
    expect(BOT_LEVELS.map((l) => l.elo)).toEqual([400, 800, 1200, 1600, 2000, 2400]);
  });

  it('uses UCI_Elo >= 1320 and random moves only below 1320', () => {
    expect(getLevel(400)).toEqual({ elo: 400, uciElo: 1320, randomRate: 0.45, movetime: 300 });
    expect(getLevel(800)).toEqual({ elo: 800, uciElo: 1320, randomRate: 0.25, movetime: 400 });
    expect(getLevel(1200)).toEqual({ elo: 1200, uciElo: 1320, randomRate: 0.1, movetime: 500 });
    expect(getLevel(1600)).toEqual({ elo: 1600, uciElo: 1600, randomRate: 0, movetime: 800 });
    expect(getLevel(2000)).toEqual({ elo: 2000, uciElo: 2000, randomRate: 0, movetime: 1000 });
    expect(getLevel(2400)).toEqual({ elo: 2400, uciElo: 2400, randomRate: 0, movetime: 1200 });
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
