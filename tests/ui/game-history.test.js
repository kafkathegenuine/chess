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
