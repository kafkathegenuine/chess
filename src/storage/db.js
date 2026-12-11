import { openDB, deleteDB } from 'idb';

const DB_NAME = 'chess-app';
const DB_VERSION = 2;

let dbPromise = null;

/** @returns {Promise<import('idb').IDBPDatabase>} */
export function openDb() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          const games = db.createObjectStore('games', { keyPath: 'id' });
          games.createIndex('createdAt', 'createdAt');
          games.createIndex('status', 'status');
        }
        // 서버로 아직 보내지 않은 변경: { id: 게임 id, at: 바꾼 시각(ms) }. 지운 게임도 id만 남는다
        if (oldVersion < 2) db.createObjectStore('outbox', { keyPath: 'id' });
      },
    });
  }
  return dbPromise;
}

export async function _resetDbForTests() {
  if (dbPromise) (await dbPromise).close();
  dbPromise = null;
  await deleteDB(DB_NAME);
}
