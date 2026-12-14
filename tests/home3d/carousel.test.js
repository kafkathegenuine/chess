import { describe, it, expect } from 'vitest';
import { layoutPiece, rubberBand, settleIndex, approach, keyAction } from '../../src/home3d/carousel.js';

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
