import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  STAR_POT, getStars, gameReward, hintsLeft, awardGame, wasAwarded, ownsTheme, buyTheme, grandfatherThemes,
  getWallet, setWallet, mergeWallet, sameWallet,
} from '../src/stars.js';

let store;
beforeEach(() => {
  store = new Map();
  vi.stubGlobal('localStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) });
  vi.stubGlobal('window', { dispatchEvent: () => {} });
  vi.stubGlobal('CustomEvent', class { constructor(type, init) { this.type = type; this.detail = init?.detail; } });
});

describe('gameReward', () => {
  it('gives 5 for a win without hints, one less per hint, at least 1', () => {
    expect(STAR_POT).toBe(5);
    expect(gameReward('win', 0)).toBe(5);
    expect(gameReward('win', 2)).toBe(3);
    expect(gameReward('win', 5)).toBe(1);
  });
  it('gives nothing for a draw or a loss', () => {
    expect(gameReward('loss', 0)).toBe(0);
    expect(gameReward('draw', 0)).toBe(0);
  });
  it('counts hints left in the game', () => {
    expect(hintsLeft(0)).toBe(5);
    expect(hintsLeft(5)).toBe(0);
    expect(hintsLeft(7)).toBe(0);
  });
});

describe('wallet', () => {
  it('awards a game only once', () => {
    expect(awardGame('g1', 4)).toBe(4);
    expect(awardGame('g1', 4)).toBe(0);
    expect(getStars()).toBe(4);
    expect(wasAwarded('g1')).toBe(true);
  });

  it('a lost game is remembered so a later win of the same game earns nothing', () => {
    awardGame('g1', 0);
    expect(awardGame('g1', 5)).toBe(0);
    expect(getStars()).toBe(0);
  });

  it('buys a paid theme when there are enough stars', () => {
    const t = { id: 'wood4', price: 3 };
    expect(ownsTheme('board', t)).toBe(false);
    expect(buyTheme('board', t)).toBe(false); // 0개
    awardGame('g', 5);
    expect(buyTheme('board', t)).toBe(true);
    expect(getStars()).toBe(2);
    expect(ownsTheme('board', t)).toBe(true);
    expect(buyTheme('board', t)).toBe(true); // 이미 가졌으면 또 빼지 않는다
    expect(getStars()).toBe(2);
  });

  it('free themes are always owned', () => {
    expect(ownsTheme('background', { id: 'white' })).toBe(true);
  });

  it('keeps paid themes chosen before stars existed, once', () => {
    grandfatherThemes([['board', { id: 'wood4', price: 3 }], ['background', { id: 'white' }]]);
    expect(ownsTheme('board', { id: 'wood4', price: 3 })).toBe(true);
    expect(getStars()).toBe(0); // 공짜로 친다
    grandfatherThemes([['board', { id: 'metal', price: 3 }]]);
    expect(ownsTheme('board', { id: 'metal', price: 3 })).toBe(false);
  });

  it('moves the old balance-based storage over once', () => {
    store.set('chess.stars', '7');
    store.set('chess.ownedThemes', JSON.stringify(['background:forest-path']));
    store.set('chess.starAwards', JSON.stringify(['old-game']));
    expect(getStars()).toBe(7);
    expect(ownsTheme('background', { id: 'forest-path', price: 5 })).toBe(true);
    expect(awardGame('old-game', 5)).toBe(0);
    expect(getWallet().grandfathered).toBe(true);
  });
});

describe('mergeWallet (기기끼리 맞추기)', () => {
  it('unions earnings and purchases from two devices', () => {
    const pc = { awards: { a: 5, b: 3 }, owned: { 'background:forest-path': 5 } };
    const phone = { awards: { b: 3, c: 4 }, owned: { 'board:marble': 3 } };
    const m = mergeWallet(pc, phone);
    expect(m.awards).toEqual({ a: 5, b: 3, c: 4 });
    expect(m.owned).toEqual({ 'background:forest-path': 5, 'board:marble': 3 });
    expect(getStars(m)).toBe(12 - 8);
    expect(sameWallet(mergeWallet(m, pc), m)).toBe(true); // 다시 합쳐도 그대로
  });

  it('ignores junk from the server', () => {
    setWallet(mergeWallet(getWallet(), { awards: { x: 'a', y: -2, z: 2 }, owned: null }));
    expect(getStars()).toBe(2);
  });
});

describe('withJosa', () => {
  it('picks the particle by the last syllable', async () => {
    const { withJosa } = await import('../src/ui/settings-panel.js');
    expect(withJosa('숲길', '을', '를')).toBe('숲길을');
    expect(withJosa('나무', '을', '를')).toBe('나무를');
    expect(withJosa('푸른 결', '은', '는')).toBe('푸른 결은');
  });
});
