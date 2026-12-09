import { openDB, deleteDB } from 'idb';

const DB_NAME = 'chess-app';
const DB_VERSION = 1;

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
