import { describe, it, expect } from 'vitest';
import { HOME_BACKGROUNDS, DEFAULT_HOME_BG, homeBackground } from '../../src/ui/home-backgrounds.js';

describe('home backgrounds', () => {
  it('안개 블루·파스텔 메시·골든 다크, 기본은 안개 블루', () => {
    expect(HOME_BACKGROUNDS.map((b) => b.name)).toEqual(['안개 블루', '파스텔 메시', '골든 다크']);
    expect(DEFAULT_HOME_BG).toBe('fog');
  });
  it('어두운 배경만 tone이 dark(글자·아이콘을 밝게)', () => {
    expect(HOME_BACKGROUNDS.map((b) => b.tone)).toEqual(['light', 'light', 'dark']);
  });
  it('저장된 id를 그대로 찾는다', () => {
    expect(homeBackground('pastel').id).toBe('pastel');
  });
  it('모르는 id나 빈 값이면 기본 배경', () => {
    expect(homeBackground('white').id).toBe('fog');
    expect(homeBackground(undefined).id).toBe('fog');
  });
});
