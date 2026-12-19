import { test, expect } from 'vitest';
import { endMarksFor } from '../../src/core/end-marks.js';

// 레갈의 메이트 마지막 국면(백 승)
const LEGAL = 'rn1q1bnr/ppp1kB1p/3p2p1/3NN3/4P3/8/PPPP1PPP/R1BbK2R b KQ - 1 7';

test('crown on the winner, red mark on the loser', () => {
  expect(endMarksFor(LEGAL, '1-0')).toEqual([
    { square: 'e1', kind: 'won' },
    { square: 'e7', kind: 'lost' },
  ]);
  expect(endMarksFor(LEGAL, '0-1')).toEqual([
    { square: 'e1', kind: 'lost' },
    { square: 'e7', kind: 'won' },
  ]);
});

test('both kings on a draw, nothing without a result', () => {
  expect(endMarksFor(LEGAL, '1/2-1/2').map((m) => m.kind)).toEqual(['draw', 'draw']);
  expect(endMarksFor(LEGAL, '*')).toEqual([]);
});
