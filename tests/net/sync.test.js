import { describe, it, expect } from 'vitest';
import { compareMoves, parseLan } from '../../src/net/sync.js';

describe('compareMoves', () => {
  it('같은 수 목록', () => expect(compareMoves(['e2e4'], ['e2e4'])).toBe('same'));
  it('빈 목록끼리', () => expect(compareMoves([], [])).toBe('same'));
  it('상대가 더 많이 뒀다', () => expect(compareMoves(['e2e4'], ['e2e4', 'e7e5'])).toBe('remote-ahead'));
  it('내가 더 많이 뒀다', () => expect(compareMoves(['e2e4', 'e7e5'], ['e2e4'])).toBe('local-ahead'));
  it('중간에 다르면 충돌', () => expect(compareMoves(['e2e4', 'e7e5'], ['e2e4', 'c7c5', 'g1f3'])).toBe('conflict'));
});

describe('parseLan', () => {
  it('보통 수', () => expect(parseLan('g1f3')).toEqual({ from: 'g1', to: 'f3' }));
  it('승격', () => expect(parseLan('e7e8q')).toEqual({ from: 'e7', to: 'e8', promotion: 'q' }));
  it('잘못된 값', () => {
    expect(parseLan('e9e8')).toBeNull();
    expect(parseLan(null)).toBeNull();
    expect(parseLan('e2e4x')).toBeNull();
  });
});
