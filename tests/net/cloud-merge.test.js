import { describe, it, expect } from 'vitest';
import { decideRemote, decideProfile, looksLikeEmail } from '../../src/net/cloud-merge.js';

const row = (updatedAt, deleted = false) => ({ id: 'g', deleted, data: deleted ? null : { id: 'g', updatedAt } });
const local = (updatedAt) => ({ id: 'g', updatedAt });

describe('decideRemote', () => {
  it('takes the newer copy of a game', () => {
    expect(decideRemote(row('2026-12-11T02:00:00Z'), local('2026-12-11T01:00:00Z'), false)).toBe('put');
    expect(decideRemote(row('2026-12-11T01:00:00Z'), local('2026-12-11T02:00:00Z'), true)).toBe('skip');
    expect(decideRemote(row('2026-12-11T01:00:00Z'), local('2026-12-11T01:00:00Z'), false)).toBe('skip');
  });

  it('adds games this device does not have, unless it just deleted them', () => {
    expect(decideRemote(row('2026-12-11T01:00:00Z'), null, false)).toBe('put');
    expect(decideRemote(row('2026-12-11T01:00:00Z'), null, true)).toBe('skip');
  });

  it('lets a deletion win', () => {
    expect(decideRemote(row(null, true), local('2026-12-11T09:00:00Z'), true)).toBe('remove');
    expect(decideRemote(row(null, true), null, false)).toBe('skip');
  });
});

describe('decideProfile', () => {
  it('keeps whichever side changed last', () => {
    expect(decideProfile({ updatedAt: 'b' }, { updatedAt: 'a' })).toBe('push');
    expect(decideProfile({ updatedAt: 'a' }, { updatedAt: 'b' })).toBe('pull');
    expect(decideProfile({}, { updatedAt: 'a' })).toBe('pull');
    expect(decideProfile({ updatedAt: 'a' }, null)).toBe('push');
    expect(decideProfile({}, null, true)).toBe('same'); // 기본값은 올리지 않는다
    expect(decideProfile({ nickname: 'noah' }, null, false)).toBe('push'); // 동기화 전에 바꾼 프로필
  });
});

describe('login input', () => {
  it('checks emails', () => {
    expect(looksLikeEmail(' me@example.com ')).toBe(true);
    expect(looksLikeEmail('me@')).toBe(false);
  });
});
