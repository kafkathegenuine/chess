import { openDb } from './db.js';

/** 기록이 바뀌면 알린다(사이드바 목록 갱신용). 테스트(node)에는 window가 없다 */
function notifyChanged() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('games-changed'));
}

/** 저장하면서 updatedAt을 찍는다. @returns 저장한 기록 */
export async function saveGame(record) {
  const saved = { ...record, updatedAt: new Date().toISOString() };
  await (await openDb()).put('games', saved);
  notifyChanged();
  return saved;
}

/** @returns {Promise<object|null>} */
export async function getGame(id) {
  return (await (await openDb()).get('games', id)) ?? null;
}

/** 최신순 */
export async function listGames() {
  const all = await (await openDb()).getAllFromIndex('games', 'createdAt');
  return all.reverse();
}

/** 가장 최근의 진행 중 게임, 없으면 null */
export async function getOngoingGame() {
  const ongoing = await (await openDb()).getAllFromIndex('games', 'status', 'ongoing');
  ongoing.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return ongoing[0] ?? null;
}

export async function deleteGame(id) {
  await (await openDb()).delete('games', id);
  notifyChanged();
}

export async function deleteAllGames() {
  await (await openDb()).clear('games');
  notifyChanged();
}

/** 같은 id가 이미 있으면 건너뛴다. @returns {{ added: number, skipped: number }} */
export async function importGames(records) {
  const db = await openDb();
  const tx = db.transaction('games', 'readwrite');
  let added = 0;
  let skipped = 0;
  for (const r of records) {
    if (await tx.store.getKey(r.id)) skipped++;
    else {
      await tx.store.add(r);
      added++;
    }
  }
  await tx.done;
  notifyChanged();
  return { added, skipped };
}
