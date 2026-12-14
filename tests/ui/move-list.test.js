import { describe, test, expect } from 'vitest';
import { sanLabel, moveRows } from '../../src/ui/move-list.js';

describe('sanLabel', () => {
  test('기물 수는 기물 글자를 뺀다', () => {
    expect(sanLabel('Nf3')).toEqual({ role: 'knight', text: 'f3' });
    expect(sanLabel('Bxd2+')).toEqual({ role: 'bishop', text: 'xd2+' });
    expect(sanLabel('Kxe2')).toEqual({ role: 'king', text: 'xe2' });
  });
  test('폰 수는 그대로, 캐슬링은 그림 없음', () => {
    expect(sanLabel('exd5')).toEqual({ role: 'pawn', text: 'exd5' });
    expect(sanLabel('e8=Q+')).toEqual({ role: 'pawn', text: 'e8=Q+' });
    expect(sanLabel('O-O-O')).toEqual({ role: null, text: 'O-O-O' });
  });
});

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
