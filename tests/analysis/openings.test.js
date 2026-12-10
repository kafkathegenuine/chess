import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { setOpeningData, isBookPosition, openingName, positionKey } from '../../src/analysis/openings.js';

const fensOf = (sans) => {
  const c = new Chess();
  const out = [c.fen()];
  for (const s of sans) {
    c.move(s);
    out.push(c.fen());
  }
  return out;
};

afterEach(() => setOpeningData({}));

describe('openings', () => {
  it('ignores move counters when keying a position', () => {
    expect(positionKey('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1')).toBe(
      positionKey('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 7'),
    );
  });

  it('knows the real opening data', () => {
    setOpeningData(JSON.parse(readFileSync(new URL('../../src/analysis/openings-data.json', import.meta.url), 'utf8')));
    const fens = fensOf(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6']);
    expect(fens.slice(1).every(isBookPosition)).toBe(true);
    expect(openingName(fens)).toMatch(/Italian Game: Two Knights Defense/);
    expect(isBookPosition(fensOf(['a3', 'h6', 'Ra2', 'Rh7']).at(-1))).toBe(false);
  });

  it('has no name before the data is loaded', () => {
    expect(openingName(fensOf(['e4']))).toBeNull();
  });
});
