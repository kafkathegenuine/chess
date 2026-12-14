import { describe, it, expect } from 'vitest';
import { hasUnreadSince } from '../../src/net/lobby-unread.js';

const m = (from, at) => ({ from, at, id: `${from}${at}`, text: 'x', name: from });

describe('hasUnreadSince', () => {
  it('is true for a message from someone else after the mark', () => {
    expect(hasUnreadSince([m('bob', 200)], 100, 'me')).toBe(true);
  });
  it('ignores history older than the mark (synced on connect)', () => {
    expect(hasUnreadSince([m('bob', 50), m('ann', 99)], 100, 'me')).toBe(false);
  });
  it('ignores my own messages', () => {
    expect(hasUnreadSince([m('me', 200)], 100, 'me')).toBe(false);
  });
  it('is false for no messages', () => {
    expect(hasUnreadSince([], 100, 'me')).toBe(false);
  });
});

describe('unread mark (page-wide)', () => {
  it('starts at page load and only moves when the lobby is read, not when home remounts', async () => {
    const { getUnreadMark, markLobbyRead } = await import('../../src/net/lobby-unread.js');
    const first = getUnreadMark();
    expect(first).toBeLessThanOrEqual(Date.now());
    expect(getUnreadMark()).toBe(first); // 다시 읽어도(홈을 다시 열어도) 그대로
    markLobbyRead(first + 5000);
    expect(getUnreadMark()).toBe(first + 5000);
  });
});
