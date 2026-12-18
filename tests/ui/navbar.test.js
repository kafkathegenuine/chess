import { describe, it, expect } from 'vitest';
import { tabForHash, tabMove } from '../../src/ui/nav-tabs.js';

describe('tabForHash', () => {
  it('홈 주소는 홈 탭', () => {
    expect(tabForHash('')).toBe('home');
    expect(tabForHash('#')).toBe('home');
    expect(tabForHash('#/')).toBe('home');
  });
  it('프로필(옛 설정·기록 주소 포함)은 프로필 탭', () => {
    expect(tabForHash('#/profile')).toBe('profile');
    expect(tabForHash('#/profile/edit')).toBe('profile');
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

describe('tabMove (탭을 옮길 때 미는 방향)', () => {
  it('홈 → 프로필은 오른쪽 탭으로(next)', () => {
    expect(tabMove('#/', '#/profile')).toBe('next');
    expect(tabMove('', '#/profile')).toBe('next');
  });
  it('프로필 → 홈은 왼쪽 탭으로(prev)', () => {
    expect(tabMove('#/profile', '#/')).toBe('prev');
    expect(tabMove('#/settings', '#/')).toBe('prev'); // 옛 주소도 프로필로 본다
  });
  it('같은 탭이거나 탭이 아닌 화면이 끼면 밀지 않는다', () => {
    expect(tabMove('#/', '#/')).toBe(null);
    expect(tabMove(null, '#/')).toBe(null); // 앱을 처음 열 때
    expect(tabMove('#/game/abc', '#/')).toBe(null);
    expect(tabMove('#/', '#/setup/bot')).toBe(null);
  });
});
