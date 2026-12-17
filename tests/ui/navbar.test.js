import { describe, it, expect } from 'vitest';
import { tabForHash } from '../../src/ui/nav-tabs.js';

describe('tabForHash', () => {
  it('홈 주소는 홈 탭', () => {
    expect(tabForHash('')).toBe('home');
    expect(tabForHash('#')).toBe('home');
    expect(tabForHash('#/')).toBe('home');
  });
  it('프로필(옛 설정·기록 주소 포함)은 프로필 탭', () => {
    expect(tabForHash('#/profile')).toBe('profile');
    expect(tabForHash('#/settings')).toBe('profile');
    expect(tabForHash('#/history')).toBe('profile');
  });
  it('대국·복기·준비·온라인은 고른 탭이 없다', () => {
    expect(tabForHash('#/game/abc')).toBe(null);
    expect(tabForHash('#/review/abc/profile')).toBe(null);
    expect(tabForHash('#/setup/bot')).toBe(null);
    expect(tabForHash('#/online')).toBe(null);
  });
});
