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

test('모든 테마는 id가 겹치지 않고 칸 색 두 가지가 있다', async () => {
  const { BOARD_THEMES } = await import('../../src/ui/board-themes.js');
  expect(new Set(BOARD_THEMES.map((t) => t.id)).size).toBe(BOARD_THEMES.length);
  for (const t of BOARD_THEMES) expect(t.light).toMatch(/^#[0-9a-f]{6}$/) && expect(t.dark).toMatch(/^#[0-9a-f]{6}$/);
});

test('질감 판은 그림과 미리보기가 있고, 판 바탕은 그 그림', async () => {
  const { BOARD_THEMES, boardBackground, boardSwatchBackground } = await import('../../src/ui/board-themes.js');
  const textures = BOARD_THEMES.filter((t) => 'image' in t);
  expect(textures.map((t) => t.id)).toEqual(['wood4', 'olive', 'marble', 'metal', 'blue2']);
  for (const t of textures) {
    expect(t.image).toBeTruthy();
    expect(t.thumb).toBeTruthy();
    expect(boardBackground(t)).toContain(t.image);
    expect(boardSwatchBackground(t)).toContain(t.thumb);
  }
  expect(boardBackground(BOARD_THEMES[0])).toContain('repeating-conic-gradient(#c9c9c6');
});
