import { describe, it, expect } from 'vitest';
import { botLine, botEndLine } from '../../src/bot/bot-talk.js';
import { BOTS, botFor } from '../../src/bot/bots.js';
import { BOT_LEVELS } from '../../src/bot/levels.js';

const mv = (color, san, extra = {}) => ({ color, san, ...extra });
const GRADING = /실수|블런더|최고의 수|좋은 수|부정확/;

describe('BOTS', () => {
  it('has one character per bot level, lowest rating first', () => {
    expect(BOTS.map((b) => b.elo)).toEqual(BOT_LEVELS.map((l) => l.elo));
    expect(BOTS.map((b) => b.name)).toEqual(['슈타르크', '아이젠', '하이터', '자인', '페른', '힘멜']);
    expect(botFor(9999).name).toBe('슈타르크');
  });
});

describe.each(BOTS)('botLine ($name)', ({ elo }) => {
  const say = (history, botColor = 'black') => botLine({ history, botColor, elo });

  it('greets before any move', () => {
    expect(say([])).toBeTruthy();
    expect(say([], 'white')).toBeTruthy();
  });

  it('reacts to captures, checks and castling without judging the move', () => {
    expect(say([mv('white', 'Bxf7+', { captured: 'p' })])).toContain('체크');
    expect(say([mv('white', 'e4'), mv('black', 'Qxd1+', { captured: 'q' })])).toContain('체크');
    expect(say([mv('white', 'e4'), mv('black', 'Bxd1', { captured: 'q' })])).toContain('퀸');
    expect(say([mv('white', 'Nxe5', { captured: 'p' })])).toContain('폰');
    expect(say([mv('white', 'Nxe5', { captured: 'n' }), mv('black', 'a6'), mv('white', 'Bxc6', { captured: 'n' })])).toContain('나이트');
    expect(say([mv('white', 'e4'), mv('black', 'O-O')])).toContain('킹');
  });

  it('uses the right particle after piece names', () => {
    for (let n = 1; n <= 4; n++) {
      const h = [...Array(n - 1)].map(() => mv('white', 'a3')).concat(mv('white', 'Nxe5', { captured: 'p' }));
      expect(say(h)).not.toMatch(/폰를|폰는/);
    }
  });

  it('says the same thing for the same position and never grades', () => {
    const h = [mv('white', 'e4'), mv('black', 'e5'), mv('white', 'Nf3'), mv('black', 'd6')];
    expect(say(h.slice(0, 3))).toBe(say(h.slice(0, 3)));
    for (let n = 0; n <= h.length; n++) expect(say(h.slice(0, n))).not.toMatch(GRADING);
  });

  it('has an end line for every outcome', () => {
    for (const o of ['win', 'loss', 'draw']) {
      expect(botEndLine(o, { elo })).toBeTruthy();
      expect(botEndLine(o, { elo, analyzing: true })).toContain('중');
    }
  });
});
