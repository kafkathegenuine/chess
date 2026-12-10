/**
 * 오프닝 정석(이론) 판정과 오프닝 이름. 데이터는 openings-data.json(scripts/build-openings.js로 만든다).
 * 데이터는 따로 받아 오므로 loadOpenings()가 끝나기 전에는 isBookPosition이 항상 false다.
 */

/**
 * 국면 키: FEN의 기물 배치·차례·캐슬링 권리(앙파상·수 세기는 뺀다)의 32비트 FNV-1a 해시.
 * 정석 국면 약 1만 개라 서로 다른 국면이 같은 키가 될 일은 사실상 없다.
 */
export function positionKey(fen) {
  const s = fen.split(' ').slice(0, 3).join(' ');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

let book = null; // Set<number>
let names = null; // Map<number, string>
let loading = null;

/** 데이터를 한 번만 불러온다 */
export function loadOpenings() {
  loading ??= import('./openings-data.json')
    .then((m) => setOpeningData(m.default))
    .catch((err) => {
      console.error('오프닝 데이터를 불러오지 못했어요', err);
      loading = null;
    });
  return loading;
}

/** 데이터 적용(테스트에서도 쓴다) */
export function setOpeningData(data) {
  book = new Set(data.book ? data.book.split(',').map((k) => parseInt(k, 36)) : []);
  names = new Map(Object.entries(data.names ?? {}).map(([k, v]) => [parseInt(k, 36), v]));
}

export function isBookPosition(fen) {
  return Boolean(book?.has(positionKey(fen)));
}

/**
 * 게임이 지나간 국면 중 이름이 있는 마지막 정석 국면의 오프닝 이름.
 * @param {string[]} fens 국면 목록(시작 국면 포함)
 * @returns {string|null}
 */
export function openingName(fens) {
  if (!names) return null;
  let found = null;
  for (let i = 1; i < fens.length; i++) {
    const key = positionKey(fens[i]);
    if (!book.has(key)) break;
    found = names.get(key) ?? found;
  }
  return found;
}
