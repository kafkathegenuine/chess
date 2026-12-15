import { describe, it, expect } from 'vitest';
import { planSync, takebackPlies, validTakeback } from '../../src/net/sync.js';

const h = (...colors) => colors.map((color) => ({ color }));

describe('takebackPlies', () => {
  it('둔 수가 없으면 0', () => expect(takebackPlies([], 'white')).toBe(0));
  it('내 수가 마지막이면 1', () => expect(takebackPlies(h('white'), 'white')).toBe(1));
  it('상대가 응수했으면 2', () => expect(takebackPlies(h('white', 'black'), 'white')).toBe(2));
  it('흑이 아직 안 뒀으면 0', () => expect(takebackPlies(h('white'), 'black')).toBe(0));
});

describe('validTakeback', () => {
  // 나는 흑, 백이 요청한다
  it('같은 국면의 요청은 받는다', () => {
    expect(validTakeback(h('white'), 'black', { len: 1, plies: 1 })).toBe(true);
    expect(validTakeback(h('white', 'black'), 'black', { len: 2, plies: 2 })).toBe(true);
  });
  it('그사이 수가 바뀌었으면 거절', () => expect(validTakeback(h('white', 'black'), 'black', { len: 1, plies: 1 })).toBe(false));
  it('내 수만 되돌리려 하면 거절', () => expect(validTakeback(h('white', 'black'), 'black', { len: 2, plies: 1 })).toBe(false));
  it('이상한 수 개수', () => {
    expect(validTakeback(h('white'), 'black', { len: 1, plies: 3 })).toBe(false);
    expect(validTakeback(h('white'), 'black', {})).toBe(false);
  });
});

describe('planSync', () => {
  it('횟수가 같으면 수가 많은 쪽에 맞춘다', () => {
    expect(planSync(['e2e4'], ['e2e4', 'e7e5'])).toEqual({ keep: 1, add: ['e7e5'], tb: 0, iKnowMore: false });
    expect(planSync(['e2e4', 'e7e5'], ['e2e4'])).toEqual({ keep: 2, add: [], tb: 0, iKnowMore: true });
    expect(planSync(['e2e4'], ['e2e4'])).toEqual({ keep: 1, add: [], tb: 0, iKnowMore: false });
  });
  it('갈라졌으면 null', () => expect(planSync(['e2e4', 'e7e5'], ['e2e4', 'c7c5'])).toBeNull());
  it('상대가 받아 준 무르기를 놓쳤다: 상대 국면으로 되돌린다', () => {
    expect(planSync(['e2e4', 'e7e5'], [], 0, 1)).toEqual({ keep: 0, add: [], tb: 1, iKnowMore: false });
  });
  it('무른 뒤 다른 수를 뒀다', () => {
    expect(planSync(['e2e4', 'e7e5'], ['d2d4'], 0, 1)).toEqual({ keep: 0, add: ['d2d4'], tb: 1, iKnowMore: false });
  });
  it('내가 더 최근 무르기를 알면 상대의 긴 수 목록을 따르지 않고 알려 준다', () => {
    expect(planSync([], ['e2e4', 'e7e5'], 1, 0)).toEqual({ keep: 0, add: [], tb: 1, iKnowMore: true });
  });
});
