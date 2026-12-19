import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import {
  pieceMaterial,
  movePhases,
  phaseAccuracy,
  gameRating,
  gradeCounts,
  highlights,
  summaryLine,
  outcomeFor,
  ENDGAME_MATERIAL,
} from '../../src/analysis/game-summary.js';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const ev = (cp) => ({ cp, mate: null, best: null, pv: [], depth: 16 });

function play(sans, startFen) {
  const c = new Chess(startFen);
  const fens = [c.fen()];
  const history = sans.map((s) => {
    const m = c.move(s);
    fens.push(c.fen());
    return { san: m.san, color: m.color === 'w' ? 'white' : 'black', lan: m.lan };
  });
  return { history, fens };
}

describe('pieceMaterial', () => {
  it('counts pieces of both sides without pawns and kings', () => {
    expect(pieceMaterial(START)).toBe(2 * (9 + 5 + 5 + 3 + 3 + 3 + 3));
    expect(pieceMaterial('4k3/8/8/8/8/8/4P3/R3K3 w - - 0 1')).toBe(5);
  });
});

describe('movePhases', () => {
  it('is opening for the first 10 moves, then middlegame', () => {
    const fens = Array.from({ length: 23 }, () => START);
    const p = movePhases(fens);
    expect(p).toHaveLength(22);
    expect(p[0]).toBe('opening');
    expect(p[19]).toBe('opening');
    expect(p[20]).toBe('middle');
  });

  it('switches to endgame once material is low and stays there', () => {
    const low = '4k3/8/8/8/8/8/4P3/R3K3 w - - 0 1';
    expect(pieceMaterial(low)).toBeLessThanOrEqual(ENDGAME_MATERIAL);
    expect(movePhases([START, low, START])).toEqual(['opening', 'end']);
  });
});

describe('phaseAccuracy', () => {
  it('averages move accuracy per phase and color; null when nothing was played there', () => {
    const { history, fens } = play(['e4', 'e5']);
    const r = phaseAccuracy(history, [ev(30), ev(30), ev(30)], fens);
    expect(r.map((x) => x.id)).toEqual(['opening', 'middle', 'end']);
    expect(r[0].white).toBeCloseTo(100, 0);
    expect(r[0].black).toBeCloseTo(100, 0);
    expect(r[1]).toMatchObject({ white: null, black: null });
  });

  it('skips moves whose evaluations are missing', () => {
    const { history, fens } = play(['e4', 'e5']);
    const r = phaseAccuracy(history, [ev(30), null, ev(30)], fens);
    expect(r[0]).toMatchObject({ white: null, black: null });
  });
});

describe('gameRating', () => {
  it('maps accuracy to a rounded rating estimate that grows with accuracy', () => {
    expect(gameRating(null)).toBeNull();
    expect(gameRating(70)).toBe(1100);
    expect(gameRating(90)).toBe(2050);
    expect(gameRating(96.4)).toBeGreaterThan(gameRating(90));
    expect(gameRating(61.2) % 50).toBe(0);
    expect(gameRating(120)).toBe(2900);
  });
});

describe('gradeCounts / highlights', () => {
  const history = [
    { color: 'white' }, { color: 'black' }, { color: 'white' }, { color: 'black' }, { color: 'white' },
  ];
  const grades = ['book', 'book', 'brilliant', 'blunder', 'best'];

  it('counts grades of one side', () => {
    expect(gradeCounts(grades, history, 'white')).toEqual({ book: 1, brilliant: 1, best: 1 });
    expect(gradeCounts(grades, history, 'black')).toEqual({ book: 1, blunder: 1 });
  });

  it('picks up to three good grades in a fixed order', () => {
    expect(highlights({ book: 4, best: 3, brilliant: 1, blunder: 2 })).toEqual([
      { grade: 'brilliant', count: 1 },
      { grade: 'best', count: 3 },
      { grade: 'book', count: 4 },
    ]);
    expect(highlights({ blunder: 3 })).toEqual([]);
  });
});

describe('summaryLine', () => {
  const { history } = play(['e4', 'e5', 'Nf3', 'd6', 'Bc4', 'Bg4', 'Nc3', 'g6', 'Nxe5', 'Bxd1', 'Bxf7+', 'Ke7', 'Nd5#']);
  const grades = ['book', 'book', 'book', 'book', 'book', 'book', 'book', 'mistake', 'brilliant', 'blunder', 'best', 'best', 'best'];

  it('names the key move of a win', () => {
    const s = summaryLine({ history, grades, myColor: 'white', outcome: 'win', accuracy: 96 });
    expect(s).toContain('이겼어요');
    expect(s).toContain('5. Nxe5');
    expect(s).toContain('깔끔하게');
  });

  it('points at the worst move from the loser side', () => {
    const s = summaryLine({ history, grades, myColor: 'black', outcome: 'loss', accuracy: 60 });
    expect(s).toContain('5... Bxd1');
  });

  it('stays generic without a color', () => {
    expect(summaryLine({ history, grades, myColor: null, outcome: null, accuracy: null })).toContain('복기 시작');
  });
});

describe('outcomeFor', () => {
  it('reads the result from my side', () => {
    expect(outcomeFor('1-0', 'white')).toBe('win');
    expect(outcomeFor('1-0', 'black')).toBe('loss');
    expect(outcomeFor('1/2-1/2', 'black')).toBe('draw');
    expect(outcomeFor('*', 'white')).toBeNull();
    expect(outcomeFor('1-0', null)).toBeNull();
  });
});
