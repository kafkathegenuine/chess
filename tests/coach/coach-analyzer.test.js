import { describe, it, expect, vi } from 'vitest';
import { createCoachAnalyzer } from '../../src/coach/coach-analyzer.js';

const A = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const B = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
const MATED = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3'; // 백이 메이트당함
const STALE = '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1';

/** analyze 호출을 하나씩 손으로 끝낼 수 있는 가짜 엔진 */
function fakeEngine() {
  const calls = [];
  return {
    calls,
    analyze: vi.fn(({ fen }) => new Promise((resolve, reject) => calls.push({ fen, resolve, reject }))),
    cancel: vi.fn(),
  };
}
const result = (cp, best) => ({ bestmove: best, lines: [{ cp, mate: null, pv: [best], depth: 16 }] });
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('createCoachAnalyzer', () => {
  it('evaluates wanted positions one at a time in the given order and caches them', async () => {
    const engine = fakeEngine();
    const onUpdate = vi.fn();
    const coach = createCoachAnalyzer({ engine, depth: 16, onUpdate });
    coach.want([A, B]);
    expect(engine.calls.map((c) => c.fen)).toEqual([A]);
    expect(engine.analyze).toHaveBeenCalledWith({ fen: A, depth: 16, multipv: 2 });
    engine.calls[0].resolve(result(30, 'e2e4'));
    await tick();
    expect(coach.get(A)).toEqual({ cp: 30, mate: null, best: 'e2e4', pv: ['e2e4'], depth: 16 });
    expect(onUpdate).toHaveBeenCalledWith(A);
    expect(engine.calls.map((c) => c.fen)).toEqual([A, B]);
    engine.calls[1].resolve(result(25, 'e7e5'));
    await tick();
    coach.want([A, B]);
    expect(engine.analyze).toHaveBeenCalledTimes(2); // 이미 아는 국면은 다시 묻지 않는다
  });

  it('follows a changed wish list after the current search', async () => {
    const engine = fakeEngine();
    const coach = createCoachAnalyzer({ engine, onUpdate: () => {} });
    coach.want([A]);
    coach.want([B]); // A 탐색 중에 바뀜: A는 끝까지 두고 다음은 B
    engine.calls[0].resolve(result(30, 'e2e4'));
    await tick();
    expect(engine.calls.map((c) => c.fen)).toEqual([A, B]);
  });

  it('scores finished positions without the engine', () => {
    const engine = fakeEngine();
    const onUpdate = vi.fn();
    const coach = createCoachAnalyzer({ engine, onUpdate });
    coach.want([MATED, STALE]);
    expect(engine.analyze).not.toHaveBeenCalled();
    expect(coach.get(MATED)).toMatchObject({ cp: -10000, mate: null, best: null });
    expect(coach.get(STALE)).toMatchObject({ cp: 0, best: null });
    expect(onUpdate).toHaveBeenCalledTimes(2);
  });

  it('retries a cancelled search but gives up after an engine error', async () => {
    const engine = fakeEngine();
    const onError = vi.fn();
    const coach = createCoachAnalyzer({ engine, onUpdate: () => {}, onError });
    coach.want([A]);
    engine.calls[0].resolve(null); // 취소됨
    await tick();
    expect(engine.calls).toHaveLength(2);
    engine.calls[1].reject(new Error('no wasm'));
    await tick();
    expect(onError).toHaveBeenCalledWith('no wasm');
    coach.want([A, B]);
    expect(engine.calls).toHaveLength(2);
  });

  it('stops asking after stop()', async () => {
    const engine = fakeEngine();
    const onUpdate = vi.fn();
    const coach = createCoachAnalyzer({ engine, onUpdate });
    coach.want([A, B]);
    coach.stop();
    expect(engine.cancel).toHaveBeenCalled();
    engine.calls[0].resolve(result(30, 'e2e4'));
    await tick();
    expect(onUpdate).not.toHaveBeenCalled();
    expect(engine.calls).toHaveLength(1);
  });
});
