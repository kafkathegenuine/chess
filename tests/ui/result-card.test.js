import { test, expect } from 'vitest';
import { resultPieces } from '../../src/ui/result-card.js';

test('이기고 지면 킹 하나, 무승부면 둘', () => {
  expect(resultPieces('1-0')).toEqual(['king']);
  expect(resultPieces('0-1')).toEqual(['king']);
  expect(resultPieces('1/2-1/2')).toEqual(['king', 'king']);
});
