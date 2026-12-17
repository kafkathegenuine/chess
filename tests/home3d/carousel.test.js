import { describe, it, expect } from 'vitest';
import { layoutPiece, rubberBand, settleIndex, approach, keyAction } from '../../src/home3d/carousel.js';
import { slotPixels, followDrag, smoothVelocity } from '../../src/home3d/carousel.js';

describe('layoutPiece', () => {
  it('centers the selected piece at full size, sharp', () => {
    const p = layoutPiece(1, 1);
    for (const [k, v] of Object.entries({ scale: 1.15, x: 0, z: 0, blur: 0, near: 1 })) expect(p[k]).toBeCloseTo(v);
  });
  it('puts a neighbour at half size, pushed back and blurred', () => {
    const p = layoutPiece(2, 1);
    expect(p.scale).toBeCloseTo(0.575);
    expect(p.x).toBeCloseTo(1.75);
    expect(p.z).toBeCloseTo(-1.6);
    expect(p.blur).toBeCloseTo(1.6);
    expect(p.near).toBe(0);
  });
  it('tightens spacing beyond one slot', () => {
    expect(layoutPiece(3, 1).x).toBeCloseTo(1.75 + 1.75 * 0.6);
    expect(layoutPiece(0, 3).x).toBeCloseTo(-(1.75 + 2 * 1.75 * 0.6));
  });
  it('eases size between slots (smoothstep)', () => {
    expect(layoutPiece(1, 1.5).scale).toBeCloseTo(1.15 * 0.75);
  });
});

describe('rubberBand', () => {
  it('leaves the valid range alone and resists past the ends', () => {
    expect(rubberBand(2.2)).toBe(2.2);
    expect(rubberBand(-1)).toBeCloseTo(-0.3);
    expect(rubberBand(4)).toBeCloseTo(3.3);
  });
});

describe('settleIndex', () => {
  it('snaps to the nearest slot when released slowly', () => {
    expect(settleIndex(1.4, 0)).toBe(1);
  });
  it('moves at most one extra slot for a fast flick', () => {
    expect(settleIndex(1.1, -50)).toBe(2);
    expect(settleIndex(1.1, 50)).toBe(0);
  });
  it('never leaves the ends', () => {
    expect(settleIndex(-0.3, 10)).toBe(0);
    expect(settleIndex(3.3, -10)).toBe(3);
  });
});

describe('approach', () => {
  it('moves part of the way and lands on target over time', () => {
    const a = approach(0, 1, 0.1);
    expect(a).toBeGreaterThan(0.4);
    expect(a).toBeLessThan(0.6);
    let v = 0;
    for (let i = 0; i < 120; i++) v = approach(v, 1, 1 / 60);
    expect(v).toBeCloseTo(1, 3);
  });
});

describe('keyAction', () => {
  it('maps arrows and Enter', () => {
    expect(keyAction({ key: 'ArrowLeft' })).toBe('left');
    expect(keyAction({ key: 'ArrowRight' })).toBe('right');
    expect(keyAction({ key: 'Enter' })).toBe('press');
    expect(keyAction({ key: 'a' })).toBeNull();
  });
  it('ignores a held-down Enter so it cannot also confirm the dialog that follows', () => {
    expect(keyAction({ key: 'Enter', repeat: true })).toBeNull();
  });
  it('ignores keys with modifiers', () => {
    expect(keyAction({ key: 'ArrowLeft', altKey: true })).toBeNull();
  });
});

import { pixelRect, blurFilter } from '../../src/home3d/carousel.js';

describe('pixelRect (기물이 차지하는 화면 영역)', () => {
  it('NDC 점들을 위-왼쪽 기준 픽셀 상자로 바꾸고 여백을 더한다', () => {
    // 가운데 절반: x -0.5~0.5, y -0.5~0.5 → 100×100 캔버스의 25~75
    const r = pixelRect([{ x: -0.5, y: 0.5 }, { x: 0.5, y: -0.5 }], 100, 100, 5);
    expect(r).toEqual({ x: 20, y: 20, w: 60, h: 60 });
  });
  it('y는 위가 0이다(NDC는 위가 +1)', () => {
    const r = pixelRect([{ x: -1, y: 1 }, { x: 0, y: 0.5 }], 200, 100, 0);
    expect(r).toEqual({ x: 0, y: 0, w: 100, h: 25 });
  });
  it('캔버스 밖으로 나간 부분은 잘라 낸다', () => {
    const r = pixelRect([{ x: 0.8, y: 0.2 }, { x: 1.5, y: -0.2 }], 100, 100, 4);
    expect(r).toEqual({ x: 86, y: 36, w: 14, h: 28 });
  });
  it('완전히 화면 밖이면 null', () => {
    expect(pixelRect([{ x: 1.2, y: 0 }, { x: 1.6, y: 0.3 }], 100, 100, 2)).toBeNull();
  });
});

describe('blurFilter (흐림 값을 0.05px 단위로)', () => {
  it('아주 작으면 흐림 없음', () => {
    expect(blurFilter(0.02)).toBe('none');
  });
  it('0.05px 단위로 맞춰서 조금 바뀐 값은 같은 글자가 된다', () => {
    expect(blurFilter(0.81)).toBe('blur(0.80px)');
    expect(blurFilter(0.82)).toBe('blur(0.80px)');
    expect(blurFilter(1.6)).toBe('blur(1.60px)');
  });
});

import { labelLook } from '../../src/home3d/carousel.js';

describe('labelLook (기물 아래 이름의 크기·흐림·진하기)', () => {
  it('가운데 기물의 이름은 원래 크기, 선명', () => {
    const l = layoutPiece(1, 1);
    expect(labelLook(l)).toEqual({ scale: 1, blur: 0, opacity: 1 });
  });
  it('옆 기물의 이름은 작고 흐리고 옅다(기물만큼 줄지는 않음)', () => {
    const look = labelLook(layoutPiece(2, 1));
    expect(look.scale).toBeCloseTo(0.75, 5);
    expect(look.blur).toBeCloseTo(1.6, 5);
    expect(look.opacity).toBeCloseTo(0.55, 5);
  });
});

describe('끌기 감도', () => {
  it('한 칸 넘기는 데 드는 손가락 거리: 폰은 화면 폭의 절반쯤, 넓은 화면은 300px로 막는다', () => {
    expect(slotPixels(393)).toBeCloseTo(393 / 2.3, 5);
    expect(slotPixels(1440)).toBe(300);
    expect(slotPixels(200)).toBe(150);
  });
  it('끄는 동안 기물은 손가락 위치를 바로 따라가지 않고 짧게 뒤따른다', () => {
    const one = followDrag(0, 1, 1 / 60);
    expect(one).toBeGreaterThan(0.2);
    expect(one).toBeLessThan(0.5);
    // 0.2초면 거의 다 따라온다
    let x = 0;
    for (let i = 0; i < 12; i++) x = followDrag(x, 1, 1 / 60);
    expect(x).toBeGreaterThan(0.97);
  });
  it('손을 뗄 때 속도는 마지막 한 번이 아니라 최근 움직임을 고르게 섞는다', () => {
    expect(smoothVelocity(0, 2)).toBeCloseTo(0.8, 5);
    expect(smoothVelocity(1, 1)).toBe(1);
  });
});
