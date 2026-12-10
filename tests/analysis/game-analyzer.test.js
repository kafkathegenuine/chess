import { describe, it, expect, vi } from 'vitest';
import { createGameAnalyzer } from '../../src/analysis/game-analyzer.js';
import { buildPositions } from '../../src/core/replay.js';

// 1.f3 e5 2.g4 Qh4# — 국면 5개, 마지막은 메이트
const record = {
  id: 'g1',
  status: 'finished',
  result: '0-1',
  pgn: '1. f3 e5 2. g4 Qh4# 0-1',
  evals: [null, null, null, null, null],
  grades: [null, null, null, null],
  analysis: { state: 'none', depth: null, engine: null, accuracy: null },
};

const res = (cp, best) => ({ bestmove: best, lines: [{ cp, mate: null, pv: [best], depth: 16 }] });

function fakeEngine(answers) {
  return {
    analyze: vi.fn(async ({ fen }) => answers.shift()?.(fen) ?? null),
    cancel: vi.fn(),
  };
}

describe('createGameAnalyzer', () => {
  it('fills missing positions in order, saving after each, and finishes with grades and accuracy', async () => {
    const engine = fakeEngine([() => res(30, 'e2e4'), () => res(-40, 'e7e5'), () => res(-60, 'd2d4'), () => res(-9000, 'd8h4')]);
    const saved = [];
    const progress = [];
    const a = createGameAnalyzer({ engine, depth: 16, save: async (r) => saved.push(r), onProgress: (p) => progress.push(p.done) });
    const out = await a.run(record);
    expect(engine.analyze).toHaveBeenCalledTimes(4); // 메이트 국면은 엔진 없이
    expect(engine.analyze.mock.calls[0][0]).toEqual({ fen: buildPositions(record).positions[0].fen, depth: 16, multipv: 2 });
    expect(saved).toHaveLength(5);
    expect(progress).toEqual([1, 2, 3, 4, 5]);
    expect(out.analysis.state).toBe('complete');
    expect(out.evals[4]).toMatchObject({ cp: -10000 });
    expect(out.grades).toHaveLength(4);
    expect(out.analysis.accuracy.white).toBeLessThan(out.analysis.accuracy.black);
  });

  it('only fills positions that are still empty', async () => {
    const half = { ...record, evals: [{ cp: 30, mate: null, best: 'e2e4', pv: [], depth: 16 }, null, null, null, null] };
    const engine = fakeEngine([() => res(-40, 'e7e5'), () => res(-60, 'd2d4'), () => res(-9000, 'd8h4')]);
    const a = createGameAnalyzer({ engine, save: async () => {} });
    const out = await a.run(half);
    expect(engine.analyze).toHaveBeenCalledTimes(3);
    expect(out.evals[0].cp).toBe(30);
  });

  it('stops quietly and keeps what was saved', async () => {
    let a;
    const engine = fakeEngine([
      () => res(30, 'e2e4'),
      () => {
        a.stop();
        return null; // 취소된 탐색
      },
    ]);
    const saved = [];
    a = createGameAnalyzer({ engine, save: async (r) => saved.push(r) });
    const out = await a.run(record);
    expect(out).toBeNull();
    expect(engine.cancel).toHaveBeenCalled();
    expect(saved).toHaveLength(1);
    expect(saved[0].analysis.state).toBe('partial');
  });

  it('rejects when the engine fails', async () => {
    const engine = { analyze: vi.fn(async () => Promise.reject(new Error('no wasm'))), cancel: vi.fn() };
    const a = createGameAnalyzer({ engine, save: async () => {} });
    await expect(a.run(record)).rejects.toThrow('no wasm');
  });
});
