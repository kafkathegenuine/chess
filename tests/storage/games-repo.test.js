import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { GameSession } from '../../src/core/game-session.js';
import { recordFromSession } from '../../src/core/record.js';
import { _resetDbForTests } from '../../src/storage/db.js';
import {
  saveGame,
  getGame,
  listGames,
  getOngoingGame,
  deleteGame,
  importGames,
} from '../../src/storage/games-repo.js';

function rec(createdAt, { finished = false } = {}) {
  const s = new GameSession();
  s.move('e2', 'e4');
  if (finished) s.resign('black');
  return { ...recordFromSession(s), createdAt };
}

beforeEach(async () => {
  await _resetDbForTests();
});

describe('games-repo', () => {
  it('saves and gets a record, stamping updatedAt', async () => {
    const r = rec('2026-12-01T00:00:00.000Z');
    const saved = await saveGame({ ...r, updatedAt: 'old' });
    expect(saved.updatedAt).not.toBe('old');
    expect(await getGame(r.id)).toEqual(saved);
    expect(await getGame('missing')).toBeNull();
  });

  it('lists newest first', async () => {
    const a = rec('2026-12-01T00:00:00.000Z', { finished: true });
    const b = rec('2026-12-03T00:00:00.000Z', { finished: true });
    const c = rec('2026-12-02T00:00:00.000Z', { finished: true });
    for (const r of [a, b, c]) await saveGame(r);
    expect((await listGames()).map((r) => r.id)).toEqual([b.id, c.id, a.id]);
  });

  it('getOngoingGame returns the newest ongoing game or null', async () => {
    expect(await getOngoingGame()).toBeNull();
    const done = rec('2026-12-05T00:00:00.000Z', { finished: true });
    const old = rec('2026-12-01T00:00:00.000Z');
    const recent = rec('2026-12-02T00:00:00.000Z');
    for (const r of [done, old, recent]) await saveGame(r);
    expect((await getOngoingGame()).id).toBe(recent.id);
  });

  it('deletes a record', async () => {
    const r = rec('2026-12-01T00:00:00.000Z');
    await saveGame(r);
    await deleteGame(r.id);
    expect(await getGame(r.id)).toBeNull();
  });

  it('importGames adds new records and skips existing ids', async () => {
    const a = rec('2026-12-01T00:00:00.000Z', { finished: true });
    const b = rec('2026-12-02T00:00:00.000Z', { finished: true });
    expect(await importGames([a, b])).toEqual({ added: 2, skipped: 0 });
    expect(await importGames([a, b])).toEqual({ added: 0, skipped: 2 });
    expect(await listGames()).toHaveLength(2);
  });
});

describe('deleteAllGames', () => {
  it('removes every record', async () => {
    const { deleteAllGames } = await import('../../src/storage/games-repo.js');
    await saveGame(rec('2026-12-01T00:00:00.000Z'));
    await saveGame(rec('2026-12-02T00:00:00.000Z', { finished: true }));
    await deleteAllGames();
    expect(await listGames()).toEqual([]);
  });
});
