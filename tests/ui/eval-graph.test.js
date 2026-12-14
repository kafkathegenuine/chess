import { test, expect } from 'vitest';
import { graphPoints } from '../../src/ui/eval-graph.js';

test('국면마다 x는 비율, y는 백 승률', () => {
  const ev = [{ cp: 0, mate: null }, { cp: 0, mate: null }, { cp: 0, mate: null }];
  const p = graphPoints(ev, 300, 56);
  expect(p.map((q) => q.x)).toEqual([0, 150, 300]);
  expect(p[0].y).toBeCloseTo(28);
});

test('평가가 없는 국면은 건너뛴다', () => {
  const ev = [{ cp: 0, mate: null }, null, { cp: null, mate: 2 }];
  expect(graphPoints(ev, 300, 56).map((q) => q.ply)).toEqual([0, 2]);
});

test('백 메이트는 맨 위, 흑 메이트는 맨 아래', () => {
  const ev = [{ cp: null, mate: 3 }, { cp: null, mate: -1 }];
  const p = graphPoints(ev, 300, 56);
  expect(p[0].y).toBeCloseTo(0);
  expect(p[1].y).toBeCloseTo(56);
});
