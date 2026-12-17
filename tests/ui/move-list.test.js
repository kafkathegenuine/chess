import { describe, test, expect } from 'vitest';
import { moveRows } from '../../src/ui/move-list.js';

describe('moveRows', () => {
  test('행은 번호|백|흑', () => {
    const h = [{ color: 'white' }, { color: 'black' }, { color: 'white' }];
    expect(moveRows(h)).toEqual([{ no: 1, white: 0, black: 1 }, { no: 2, white: 2, black: null }]);
  });
  test('흑부터 시작한 기록은 첫 줄 백 칸이 빈다', () => {
    const h = [{ color: 'black' }, { color: 'white' }];
    expect(moveRows(h)).toEqual([{ no: 1, white: null, black: 0 }, { no: 2, white: 1, black: null }]);
  });
  test('빈 기록은 빈 행', () => {
    expect(moveRows([])).toEqual([]);
  });
});
