import { describe, it, expect } from 'vitest';
import { sortHistory } from '../../src/ui/game-history.js';

describe('sortHistory', () => {
  it('puts the ongoing game first, then newest first, without mutating', () => {
    const games = [
      { id: 'a', status: 'finished', createdAt: '2026-12-01T00:00:00Z' },
      { id: 'b', status: 'ongoing', createdAt: '2026-11-01T00:00:00Z' },
      { id: 'c', status: 'finished', createdAt: '2026-12-10T00:00:00Z' },
    ];
    expect(sortHistory(games).map((g) => g.id)).toEqual(['b', 'c', 'a']);
    expect(games[0].id).toBe('a');
  });
});

import { historyMeta, HISTORY_PREVIEW } from '../../src/ui/game-history.js';

describe('historyMeta', () => {
  it('날짜 · 끝난 방식 · 수', () => {
    const g = { status: 'finished', createdAt: '2026-12-09T05:05:00Z', termination: 'checkmate', evals: new Array(62) };
    expect(historyMeta(g)).toMatch(/^2026\.12\.\d\d \d\d:\d\d · 체크메이트 · 31수$/);
  });
  it('진행 중이면 끝난 방식 없이 날짜 · 수', () => {
    expect(historyMeta({ status: 'ongoing', createdAt: '2026-12-09T05:05:00Z', evals: [0] })).toMatch(/^2026\.12\.\d\d \d\d:\d\d · 0수$/);
  });
  it('처음 보이는 개수는 7', () => expect(HISTORY_PREVIEW).toBe(7));
});
