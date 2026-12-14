import { test, expect, vi, beforeEach } from 'vitest';

beforeEach(() => {
  const store = new Map();
  vi.stubGlobal('localStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) });
});

test('연회색이 첫 테마', async () => {
  const { BOARD_THEMES } = await import('../../src/ui/board-themes.js');
  expect(BOARD_THEMES[0]).toMatchObject({ id: 'mono', light: '#f3f3f1', dark: '#c9c9c6' });
});

test('고른 적 없으면 기본 보드는 연회색', async () => {
  const { getPref } = await import('../../src/prefs.js');
  expect(getPref('boardTheme')).toBe('mono');
});

test('직접 고른 테마는 그대로', async () => {
  const { getPref, setPref } = await import('../../src/prefs.js');
  setPref('boardTheme', 'green');
  expect(getPref('boardTheme')).toBe('green');
});
