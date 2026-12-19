/**
 * 스타: 봇전에서 벌고 테마를 사는 데 쓰는 재화.
 *
 * - 봇전 한 판마다 스타 5개가 걸려 있다. 힌트를 한 번 누를 때마다 그중 하나를 쓴다(한 판에 최대 5번).
 * - 이기면 남은 만큼 받는다. 다 썼어도 이기면 1개, 비기거나 지면 0개.
 * - 테마: 기본 테마는 공짜, 나머지는 price만큼 사서 갖는다.
 *
 * 저장(지갑): 잔액 대신 '번 기록'과 '산 기록'을 둔다. 잔액 = 번 것의 합 − 산 값의 합.
 *   { awards: { [gameId]: 받은 개수 }, owned: { 'board:wood4': 낸 값 }, grandfathered?: true }
 * 두 기기의 지갑은 합치기만 하면 된다(합집합, mergeWallet). 그래서 로그인하면 프로필 줄에 함께 실어
 * 기기끼리 맞춘다(net/cloud-sync.js). 한 게임의 보상은 한 번만 준다(같은 게임 id는 다시 넣지 않는다).
 */

export const STAR_POT = 5; // 봇전 한 판에 걸린 스타(=그 판에 쓸 수 있는 힌트 수)

const KEY = 'chess.wallet';
// 예전(잔액을 바로 저장하던) 방식의 키: 처음 한 번 지갑으로 옮긴다
const OLD = { stars: 'chess.stars', owned: 'chess.ownedThemes', awarded: 'chess.starAwards' };

const readJson = (key, dflt) => {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? dflt : JSON.parse(raw);
  } catch {
    return dflt;
  }
};
const changed = (source = 'local') => window.dispatchEvent(new CustomEvent('stars-changed', { detail: { source } }));

/** 숫자 값만 남긴 { key: number } */
function cleanMap(m) {
  const out = {};
  if (m && typeof m === 'object') {
    for (const [k, v] of Object.entries(m)) if (Number.isFinite(v) && v >= 0) out[k] = Math.floor(v);
  }
  return out;
}

/** 저장 모양으로 다듬기(서버에서 받은 값도 이걸 거친다) */
export function cleanWallet(w) {
  return { awards: cleanMap(w?.awards), owned: cleanMap(w?.owned), ...(w?.grandfathered ? { grandfathered: true } : {}) };
}

function migrateOld() {
  const balance = Math.max(0, Math.floor(Number(readJson(OLD.stars, 0)) || 0));
  const oldOwned = readJson(OLD.owned, null);
  const awards = {};
  for (const id of readJson(OLD.awarded, [])) if (typeof id === 'string') awards[id] = 0; // 받은 게임은 다시 받지 않게
  // 예전 잔액은 이미 산 값을 뺀 것이라, 한 덩어리로 넣고 산 테마는 값 0으로 둔다
  if (balance) awards[`legacy-${Math.random().toString(36).slice(2, 10)}`] = balance;
  const owned = {};
  if (Array.isArray(oldOwned)) for (const k of oldOwned) if (typeof k === 'string') owned[k] = 0;
  return { awards, owned, ...(oldOwned !== null ? { grandfathered: true } : {}) };
}

export function getWallet() {
  const w = readJson(KEY, null);
  if (w) return cleanWallet(w);
  const migrated = migrateOld();
  localStorage.setItem(KEY, JSON.stringify(migrated));
  return migrated;
}

/** @param {'local'|'cloud'} source cloud: 다른 기기와 맞춘 결과(다시 올리지 않게) */
export function setWallet(w, source = 'local') {
  localStorage.setItem(KEY, JSON.stringify(cleanWallet(w)));
  changed(source);
}

const sum = (m) => Object.values(m).reduce((a, b) => a + b, 0);

export function getStars(w = getWallet()) {
  return Math.max(0, sum(w.awards) - sum(w.owned));
}

/** 두 지갑 합치기: 기록은 합집합(같은 칸은 큰 값) */
export function mergeWallet(a, b) {
  const x = cleanWallet(a);
  const y = cleanWallet(b);
  const merge = (p, q) => {
    const out = { ...p };
    for (const [k, v] of Object.entries(q)) out[k] = Math.max(out[k] ?? 0, v);
    return out;
  };
  return { awards: merge(x.awards, y.awards), owned: merge(x.owned, y.owned), ...(x.grandfathered || y.grandfathered ? { grandfathered: true } : {}) };
}

/** 두 지갑이 같은 기록인지 */
export function sameWallet(a, b) {
  const key = (w) => {
    const c = cleanWallet(w);
    const sort = (m) => Object.keys(m).sort().map((k) => `${k}=${m[k]}`).join(',');
    return `${sort(c.awards)}|${sort(c.owned)}|${c.grandfathered ? 1 : 0}`;
  };
  return key(a) === key(b);
}

/** 이긴 판의 보상: 힌트를 쓴 만큼 줄고 최소 1개. 비기거나 지면 0 */
export function gameReward(outcome, hintsUsed = 0) {
  if (outcome !== 'win') return 0;
  return Math.max(1, STAR_POT - Math.max(0, hintsUsed));
}

/** 한 판에 더 쓸 수 있는 힌트 수 */
export function hintsLeft(hintsUsed = 0) {
  return Math.max(0, STAR_POT - hintsUsed);
}

/**
 * 끝난 봇전의 보상을 지갑에 넣는다. 같은 게임은 한 번만(진 판도 0으로 적어 둔다).
 * @returns {number} 이번에 넣은 개수(이미 받았으면 0)
 */
export function awardGame(gameId, amount) {
  const w = getWallet();
  if (!gameId || gameId in w.awards) return 0;
  w.awards[gameId] = Math.max(0, amount);
  setWallet(w);
  return amount;
}

/** 이 게임의 보상을 이미 받았나 */
export function wasAwarded(gameId) {
  return gameId in getWallet().awards;
}

/** @param {'background'|'board'} kind @param {{ id: string, price?: number }} item */
export function ownsTheme(kind, item) {
  return !item.price || `${kind}:${item.id}` in getWallet().owned;
}

/**
 * 테마 사기. 스타가 모자라면 false.
 * @param {'background'|'board'} kind @param {{ id: string, price?: number }} item
 */
export function buyTheme(kind, item) {
  if (ownsTheme(kind, item)) return true;
  const w = getWallet();
  if (getStars(w) < item.price) return false;
  w.owned[`${kind}:${item.id}`] = item.price;
  setWallet(w);
  return true;
}

/**
 * 스타가 생기기 전부터 쓰던 유료 테마는 산 것으로 친다(이 기기에서 처음 한 번만, 값 0).
 * @param {Array<[kind: 'background'|'board', item: { id: string, price?: number } | undefined]>} current 지금 고른 테마들
 */
export function grandfatherThemes(current) {
  const w = getWallet();
  if (w.grandfathered) return;
  for (const [kind, item] of current) if (item?.price && !(`${kind}:${item.id}` in w.owned)) w.owned[`${kind}:${item.id}`] = 0;
  w.grandfathered = true;
  setWallet(w);
}
