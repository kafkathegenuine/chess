import { describe, it, expect } from 'vitest';
import { botLine, botEndLine } from '../../src/bot/bot-talk.js';

const mv = (color, san, extra = {}) => ({ color, san, ...extra });

describe('botLine', () => {
  it('greets before any move', () => {
    expect(botLine({ history: [], botColor: 'black' })).toBeTruthy();
    expect(botLine({ history: [], botColor: 'white' })).toContain('먼저');
  });

  it('reacts to captures and checks without judging the move', () => {
    expect(botLine({ history: [mv('white', 'Bxf7+', { captured: 'p' })], botColor: 'black' })).toContain('체크');
    expect(botLine({ history: [mv('white', 'e4'), mv('black', 'Bxd1', { captured: 'q' })], botColor: 'black' })).toContain('퀸');
    expect(botLine({ history: [mv('white', 'Nxe5', { captured: 'p' })], botColor: 'black' })).toContain('폰');
    expect(botLine({ history: [mv('white', 'e4'), mv('black', 'O-O')], botColor: 'black' })).toContain('킹');
  });

  it('says the same thing for the same position', () => {
    const h = [mv('white', 'e4'), mv('black', 'e5'), mv('white', 'Nf3')];
    expect(botLine({ history: h, botColor: 'black' })).toBe(botLine({ history: h, botColor: 'black' }));
  });

  it('never uses grading words', () => {
    const h = [mv('white', 'e4'), mv('black', 'e5'), mv('white', 'Nf3'), mv('black', 'd6')];
    for (let n = 0; n <= h.length; n++) {
      const s = botLine({ history: h.slice(0, n), botColor: 'black' });
      expect(s).not.toMatch(/실수|블런더|최고의 수|좋은 수|부정확/);
    }
  });
});

describe('botEndLine', () => {
  it('speaks from the bot side for each outcome', () => {
    expect(botEndLine('win')).toContain('졌다');
    expect(botEndLine('loss')).toContain('이겼');
    expect(botEndLine('draw')).toContain('비겼');
    expect(botEndLine('win', { analyzing: true })).toContain('보는 중');
  });
});
