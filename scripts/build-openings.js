/**
 * lichess-org/chess-openings(CC0)의 a~e.tsv에서 앱용 오프닝 데이터를 만든다.
 *   node scripts/build-openings.js <tsv가 있는 폴더>
 * 결과: src/analysis/openings-data.json
 *   book: 정석에 나오는 모든 국면의 키(base36, 쉼표로 이음) — 이 국면이 되는 수는 '이론'
 *   names: 국면 키 → 오프닝 이름(그 줄의 마지막 국면)
 * 국면 키는 src/analysis/openings.js의 positionKey와 같은 규칙이어야 한다.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Chess } from 'chess.js';
import { positionKey } from '../src/analysis/openings.js';

const dir = process.argv[2];
if (!dir) {
  console.error('사용법: node scripts/build-openings.js <tsv 폴더>');
  process.exit(1);
}

const book = new Set();
const names = new Map();
let lines = 0;

for (const f of ['a', 'b', 'c', 'd', 'e']) {
  const rows = readFileSync(join(dir, `${f}.tsv`), 'utf8').split(/\r?\n/).slice(1);
  for (const row of rows) {
    if (!row.trim()) continue;
    const [, name, pgn] = row.split('\t');
    const chess = new Chess();
    chess.loadPgn(pgn);
    const replay = new Chess();
    let key = null;
    for (const m of chess.history()) {
      replay.move(m);
      key = positionKey(replay.fen());
      book.add(key);
    }
    // 같은 국면에 이름이 여럿이면 먼저 나온(보통 더 일반적인) 이름을 쓴다
    if (key !== null && !names.has(key)) names.set(key, name);
    lines++;
  }
}

const out = {
  source: 'lichess-org/chess-openings (CC0-1.0)',
  book: [...book].map((k) => k.toString(36)).join(','),
  names: Object.fromEntries([...names].map(([k, v]) => [k.toString(36), v])),
};
const path = new URL('../src/analysis/openings-data.json', import.meta.url);
writeFileSync(path, JSON.stringify(out));
console.log(`오프닝 ${lines}줄, 국면 ${book.size}개, 이름 ${names.size}개`);
