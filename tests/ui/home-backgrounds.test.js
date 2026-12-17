import { describe, it, expect } from 'vitest';
import { HOME_BACKGROUNDS, DEFAULT_HOME_BG, homeBackground } from '../../src/ui/home-backgrounds.js';

describe('home backgrounds', () => {
  it('화이트·안개 블루·골든 다크·파스텔 글라스·다크 폴드·웜 라이트, 기본은 화이트', () => {
    expect(HOME_BACKGROUNDS.map((b) => b.name)).toEqual(['화이트', '안개 블루', '골든 다크', '파스텔 글라스', '다크 폴드', '웜 라이트']);
    expect(DEFAULT_HOME_BG).toBe('white');
  });
  it('어두운 배경만 tone이 dark(글자·아이콘을 밝게)', () => {
    expect(HOME_BACKGROUNDS.map((b) => b.tone)).toEqual(['light', 'light', 'dark', 'light', 'dark', 'dark']);
  });
  it('배경마다 대표색(base): 아이폰 상단 흐림·바탕색에 쓴다', () => {
    expect(HOME_BACKGROUNDS.map((b) => b.base)).toEqual(['#ffffff', '#cfe0f2', '#14151f', '#f6e6dc', '#0c0c0b', '#8a6a52']);
  });
  it('저장된 id를 그대로 찾는다', () => {
    expect(homeBackground('folds').id).toBe('folds');
  });
  it('뺀 배경(파스텔 메시)이나 모르는 id, 빈 값이면 기본 배경', () => {
    expect(homeBackground('pastel').id).toBe('white');
    expect(homeBackground('nope').id).toBe('white');
    expect(homeBackground(undefined).id).toBe('white');
  });
});
