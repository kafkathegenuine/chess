/**
 * 스타: 봇전에서 벌고 테마를 사는 데 쓰는 재화. 이 브라우저(localStorage)에 저장한다.
 *
 * - 봇전 한 판마다 스타 5개가 걸려 있다. 힌트를 한 번 누를 때마다 그중 하나를 쓴다(한 판에 최대 5번).
 * - 이기면 남은 만큼 받는다. 다 썼어도 이기면 1개, 비기거나 지면 0개.
 * - 한 게임의 보상은 한 번만 준다(다시 열어도 또 받지 않게 게임 id를 기억한다).
 * - 테마: 기본 테마는 공짜, 나머지는 price만큼 사서 갖는다.
 */

export const STAR_POT = 5; // 봇전 한 판에 걸린 스타(=그 판에 쓸 수 있는 힌트 수)

const KEY = {
  stars: 'chess.stars',
  owned: 'chess.ownedThemes', // ['background:frieren-night', 'board:wood4', …]
  awarded: 'chess.starAwards', // 보상을 준 게임 id(최근 것만)
};
const AWARD_KEEP = 300;

const read = (key, dflt) => {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? dflt : JSON.parse(raw);
  } catch {
    return dflt;
  }
};
const write = (key, v) => localStorage.setItem(key, JSON.stringify(v));
const changed = () => window.dispatchEvent(new Event('stars-changed'));

export function getStars() {
  const n = read(KEY.stars, 0);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function setStars(n) {
  write(KEY.stars, Math.max(0, Math.floor(n)));
  changed();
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
 * 끝난 봇전의 보상을 지갑에 넣는다. 같은 게임은 한 번만.
 * @returns {number} 이번에 넣은 개수(이미 받았으면 0)
 */
export function awardGame(gameId, amount) {
  const done = read(KEY.awarded, []);
  if (!gameId || done.includes(gameId)) return 0;
  write(KEY.awarded, [...done, gameId].slice(-AWARD_KEEP));
  if (amount > 0) setStars(getStars() + amount);
  return amount;
}

/** 이 게임의 보상을 이미 받았나 */
export function wasAwarded(gameId) {
  return read(KEY.awarded, []).includes(gameId);
}

const ownedSet = () => new Set(read(KEY.owned, []));

/** @param {'background'|'board'} kind @param {{ id: string, price?: number }} item */
export function ownsTheme(kind, item) {
  return !item.price || ownedSet().has(`${kind}:${item.id}`);
}

/**
 * 테마 사기. 스타가 모자라면 false.
 * @param {'background'|'board'} kind @param {{ id: string, price?: number }} item
 */
export function buyTheme(kind, item) {
  if (ownsTheme(kind, item)) return true;
  const stars = getStars();
  if (stars < item.price) return false;
  write(KEY.owned, [...ownedSet(), `${kind}:${item.id}`]);
  setStars(stars - item.price);
  return true;
}

/**
 * 스타가 생기기 전부터 쓰던 유료 테마는 산 것으로 친다(처음 한 번만).
 * @param {Array<[kind: 'background'|'board', item: { id: string, price?: number } | undefined]>} current 지금 고른 테마들
 */
export function grandfatherThemes(current) {
  if (localStorage.getItem(KEY.owned) !== null) return;
  write(KEY.owned, current.filter(([, item]) => item?.price).map(([kind, item]) => `${kind}:${item.id}`));
}
