import { describe, it, expect } from 'vitest';
import { coverRect, scaleBlur } from '../../src/home3d/liquid-backdrop.js';

describe('coverRect', () => {
  it('넓은 그림은 높이를 맞추고 가로 가운데를 자른다', () => {
    expect(coverRect(2000, 1000, 1000, 1000)).toEqual({ x: -500, y: 0, w: 2000, h: 1000 });
  });
  it('높은 그림은 가로를 맞추고 세로 가운데를 자른다', () => {
    expect(coverRect(1000, 2000, 1000, 500)).toEqual({ x: 0, y: -750, w: 1000, h: 2000 });
  });
  it('크기를 모르는 그림이면 null', () => {
    expect(coverRect(0, 0, 100, 100)).toBeNull();
  });
});

describe('scaleBlur', () => {
  it('blur(px)를 합성 배율만큼 바꾼다', () => {
    expect(scaleBlur('blur(4px)', 0.5)).toBe('blur(2px)');
  });
  it('흐림이 없으면 none', () => {
    expect(scaleBlur('', 1)).toBe('none');
    expect(scaleBlur('none', 2)).toBe('none');
  });
});
