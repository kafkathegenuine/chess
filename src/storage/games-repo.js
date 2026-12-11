import { openDb } from './db.js';

/**
 * 대전 기록 저장소(IndexedDB). 기기 동기화(src/net/cloud-sync.js)를 위해
 * 이 기기에서 바꾼 기록은 outbox에 id를 남긴다. 서버에서 받은 변경(applyRemote)은 남기지 않는다.
 */

/** 기록이 바뀌면 알린다(사이드바 목록 갱신·동기화용). 테스트(node)에는 window가 없다 */
function notifyChanged(source = 'local') {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('games-changed', { detail: { source } }));
}

/** 바꾼 게임들을 한 트랜잭션에서 기록과 outbox에 반영한다 */
async function change(fn) {
  const db = await openDb();
  const tx = db.transaction(['games', 'outbox'], 'readwrite');
  const games = tx.objectStore('games');
  const outbox = tx.objectStore('outbox');
  const at = Date.now();
  const touched = (id) => outbox.put({ id, at });
  const result = await fn(games, touched);
  await tx.done;
  notifyChanged();
  return result;
}

/** 저장하면서 updatedAt을 찍는다. @returns 저장한 기록 */
export async function saveGame(record) {
  const saved = { ...record, updatedAt: new Date().toISOString() };
  return change(async (games, touched) => {
    await Promise.all([games.put(saved), touched(saved.id)]);
    return saved;
  });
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
  await change((games, touched) => Promise.all([games.delete(id), touched(id)]));
}

export async function deleteAllGames() {
  await change(async (games, touched) => {
    const ids = await games.getAllKeys();
    await Promise.all([games.clear(), ...ids.map(touched)]);
  });
}

/** 같은 id가 이미 있으면 건너뛴다. @returns {{ added: number, skipped: number }} */
export async function importGames(records) {
  return change(async (games, touched) => {
    let added = 0;
    let skipped = 0;
    for (const r of records) {
      if (await games.getKey(r.id)) skipped++;
      else {
        await Promise.all([games.add(r), touched(r.id)]);
        added++;
      }
    }
    return { added, skipped };
  });
}

/* ---------- 동기화용 ---------- */

/** 서버로 보낼 변경 목록 */
export async function listOutbox() {
  return (await openDb()).getAll('outbox');
}

/** 보낸 변경을 지운다. 보내는 사이에 다시 바뀐 것(at이 다름)은 남긴다 */
export async function clearOutbox(entries) {
  const db = await openDb();
  const tx = db.transaction('outbox', 'readwrite');
  for (const e of entries) {
    const cur = await tx.store.get(e.id);
    if (cur && cur.at === e.at) await tx.store.delete(e.id);
  }
  await tx.done;
}

/** 이 기기의 모든 기록을 보낼 목록에 넣는다(처음 로그인했을 때) */
export async function queueAllGames() {
  const db = await openDb();
  const tx = db.transaction(['games', 'outbox'], 'readwrite');
  const at = Date.now();
  const ids = await tx.objectStore('games').getAllKeys();
  await Promise.all(ids.map((id) => tx.objectStore('outbox').put({ id, at })));
  await tx.done;
  return ids.length;
}

/**
 * 서버에서 받은 변경을 그대로 반영한다(updatedAt을 새로 찍지 않고, outbox에도 남기지 않는다).
 * 반영한 게임에 남아 있던 outbox 항목은 지운다(서버 쪽이 이겼다).
 * @param {{ put: object[], remove: string[] }} changes
 */
export async function applyRemote({ put = [], remove = [] }) {
  if (!put.length && !remove.length) return;
  const db = await openDb();
  const tx = db.transaction(['games', 'outbox'], 'readwrite');
  const games = tx.objectStore('games');
  const outbox = tx.objectStore('outbox');
  await Promise.all([
    ...put.flatMap((r) => [games.put(r), outbox.delete(r.id)]),
    ...remove.flatMap((id) => [games.delete(id), outbox.delete(id)]),
  ]);
  await tx.done;
  notifyChanged('cloud');
}
