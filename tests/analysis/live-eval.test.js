import { describe, it, expect, vi } from 'vitest';
import { createLiveEval } from '../../src/analysis/live-eval.js';

function fakeEngine() {
  const calls = [];
  return {
    calls,
    cancel: vi.fn(),
    analyze: vi.fn((opts) => {
      calls.push(opts);
      return new Promise((resolve) => (opts._resolve = resolve));
    }),
  };
}

const ongoing = (fen) => ({ fen, status: 'ongoing', result: '*' });

describe('createLiveEval', () => {
  it('analyzes a new position and forwards streamed evaluations', () => {
    const engine = fakeEngine();
    const onUpdate = vi.fn();
    const live = createLiveEval(engine, { depth: 18, onUpdate });
    live.update(ongoing('FEN1'));
    expect(engine.cancel).toHaveBeenCalled();
    expect(engine.calls[0]).toMatchObject({ fen: 'FEN1', depth: 18 });
    engine.calls[0].onInfo({ depth: 7, multipv: 1, cp: 42, mate: null, pv: [] });
    expect(onUpdate).toHaveBeenLastCalledWith({ cp: 42, mate: null, depth: 7 });
  });

  it('ignores secondary multipv lines', () => {
    const engine = fakeEngine();
    const onUpdate = vi.fn();
    createLiveEval(engine, { onUpdate }).update(ongoing('FEN1'));
    engine.calls[0].onInfo({ depth: 7, multipv: 2, cp: 10, mate: null, pv: [] });
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it('does not re-analyze the same position', () => {
    const engine = fakeEngine();
    const live = createLiveEval(engine, { onUpdate: () => {} });
    live.update(ongoing('FEN1'));
    live.update(ongoing('FEN1'));
    expect(engine.analyze).toHaveBeenCalledTimes(1);
  });

  it('reports the final result for a finished game without analyzing', () => {
    const engine = fakeEngine();
    const onUpdate = vi.fn();
    const live = createLiveEval(engine, { onUpdate });
    live.update({ fen: 'X', status: 'finished', result: '0-1' });
    expect(engine.analyze).not.toHaveBeenCalled();
    expect(onUpdate).toHaveBeenLastCalledWith({ result: '0-1' });
  });

  it('stop cancels and ignores further updates', () => {
    const engine = fakeEngine();
    const onUpdate = vi.fn();
    const live = createLiveEval(engine, { onUpdate });
    live.update(ongoing('FEN1'));
    const onInfo = engine.calls[0].onInfo;
    live.stop();
    onInfo({ depth: 9, multipv: 1, cp: 1, mate: null, pv: [] });
    live.update(ongoing('FEN2'));
    expect(onUpdate).not.toHaveBeenCalled();
    expect(engine.analyze).toHaveBeenCalledTimes(1);
  });

  it('reports engine errors', async () => {
    const engine = fakeEngine();
    engine.analyze = vi.fn(() => Promise.reject(new Error('boom')));
    const onUpdate = vi.fn();
    createLiveEval(engine, { onUpdate }).update(ongoing('FEN1'));
    await new Promise((r) => setTimeout(r, 0));
    expect(onUpdate).toHaveBeenLastCalledWith({ error: 'boom' });
  });
});
