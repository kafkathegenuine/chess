import { describe, it, expect } from 'vitest';
import { parseInfo, parseBestmove } from '../../src/engine/uci-parse.js';

describe('parseInfo', () => {
  it('parses a cp line from white to move as white POV', () => {
    const r = parseInfo('info depth 12 seldepth 18 multipv 1 score cp 34 nodes 1000 nps 5000 pv e2e4 e7e5 g1f3', 'white');
    expect(r).toEqual({ depth: 12, multipv: 1, cp: 34, mate: null, pv: ['e2e4', 'e7e5', 'g1f3'] });
  });

  it('flips the sign when black is to move', () => {
    const r = parseInfo('info depth 10 multipv 1 score cp 50 pv e7e5', 'black');
    expect(r.cp).toBe(-50);
    const m = parseInfo('info depth 10 multipv 1 score mate 2 pv d8h4', 'black');
    expect(m.mate).toBe(-2);
    expect(m.cp).toBeNull();
  });

  it('defaults multipv to 1 and ignores bound markers', () => {
    const r = parseInfo('info depth 8 score cp -12 lowerbound pv d2d4', 'white');
    expect(r.multipv).toBe(1);
    expect(r.cp).toBe(-12);
  });

  it('returns null for lines without a score', () => {
    expect(parseInfo('info depth 1 currmove e2e4 currmovenumber 1', 'white')).toBeNull();
    expect(parseInfo('info string NNUE evaluation enabled', 'white')).toBeNull();
    expect(parseInfo('readyok', 'white')).toBeNull();
  });
});

describe('parseBestmove', () => {
  it('reads the move', () => {
    expect(parseBestmove('bestmove e2e4 ponder e7e5')).toBe('e2e4');
  });
  it('returns null for (none) and other lines', () => {
    expect(parseBestmove('bestmove (none)')).toBeNull();
    expect(parseBestmove('info depth 1')).toBeUndefined();
  });
});
