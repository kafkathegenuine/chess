import { describe, test, expect } from 'vitest';
import { moveRows, scrollToShow } from '../../src/ui/move-list.js';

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

describe('scrollToShow', () => {
  test('보이는 범위 안이면 그대로', () => {
    expect(scrollToShow(100, 40, 50, 300)).toBe(50);
  });
  test('앞쪽으로 벗어나면 여백을 두고 앞으로', () => {
    expect(scrollToShow(20, 40, 50, 300, 8)).toBe(12);
  });
  test('뒤쪽으로 벗어나면 끝이 보이게', () => {
    expect(scrollToShow(400, 40, 50, 300, 8)).toBe(148);
  });
});
