import { describe, it, expect, vi } from 'vitest';
import { createBotPlayer, parseUciMove } from '../../src/bot/bot-player.js';
import { getLevel } from '../../src/bot/levels.js';

const FEN = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
const LEGAL = [
  { from: 'e7', to: 'e5' },
  { from: 'd7', to: 'd5' },
  { from: 'g8', to: 'f6' },
];

function fakeEngine(result = { bestmove: 'c7c5', lines: [] }) {
  return {
    analyze: vi.fn(() => Promise.resolve(result)),
    cancel: vi.fn(),
  };
}

describe('parseUciMove', () => {
  it('parses plain and promotion moves', () => {
    expect(parseUciMove('e2e4')).toEqual({ from: 'e2', to: 'e4' });
    expect(parseUciMove('a7a8n')).toEqual({ from: 'a7', to: 'a8', promotion: 'n' });
  });
});

describe('createBotPlayer', () => {
  it('asks the engine with the level movetime when not playing randomly', async () => {
    const engine = fakeEngine();
    const bot = createBotPlayer({ engine, level: getLevel(1600), random: () => 0.99, minDelayMs: 0 });
    const move = await bot.chooseMove(FEN, LEGAL);
    expect(engine.analyze).toHaveBeenCalledWith({ fen: FEN, movetime: 800 });
    expect(move).toEqual({ from: 'c7', to: 'c5', source: 'engine' });
  });

  it('plays a random legal move with probability randomRate', async () => {
    const engine = fakeEngine();
    const rolls = [0.1, 0.5]; // 첫 값: 랜덤 여부(0.1 < 0.45), 둘째: 어떤 수
    const bot = createBotPlayer({ engine, level: getLevel(400), random: () => rolls.shift(), minDelayMs: 0 });
    const move = await bot.chooseMove(FEN, LEGAL);
    expect(engine.analyze).not.toHaveBeenCalled();
    expect(move).toEqual({ from: 'd7', to: 'd5', source: 'random' });
  });

  it('never plays randomly at levels with randomRate 0', async () => {
    const engine = fakeEngine();
    const bot = createBotPlayer({ engine, level: getLevel(2400), random: () => 0, minDelayMs: 0 });
    expect((await bot.chooseMove(FEN, LEGAL)).source).toBe('engine');
  });

  it('returns null when cancelled during the engine search', async () => {
    let resolve;
    const engine = { analyze: vi.fn(() => new Promise((r) => (resolve = r))), cancel: vi.fn() };
    const bot = createBotPlayer({ engine, level: getLevel(1600), random: () => 0.99, minDelayMs: 0 });
    const p = bot.chooseMove(FEN, LEGAL);
    bot.cancel();
    expect(engine.cancel).toHaveBeenCalled();
    resolve(null);
    expect(await p).toBeNull();
  });

  it('returns null when cancelled during the minimum delay', async () => {
    vi.useFakeTimers();
    try {
      const bot = createBotPlayer({ engine: fakeEngine(), level: getLevel(1600), random: () => 0.99, minDelayMs: 500 });
      const p = bot.chooseMove(FEN, LEGAL);
      await vi.advanceTimersByTimeAsync(100);
      bot.cancel();
      await vi.advanceTimersByTimeAsync(500);
      expect(await p).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('waits at least minDelayMs before answering', async () => {
    vi.useFakeTimers();
    try {
      const bot = createBotPlayer({ engine: fakeEngine(), level: getLevel(1600), random: () => 0.99, minDelayMs: 400 });
      let done = false;
      bot.chooseMove(FEN, LEGAL).then(() => (done = true));
      await vi.advanceTimersByTimeAsync(399);
      expect(done).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(done).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('draws the minimum delay anew for each move when given a function', async () => {
    vi.useFakeTimers();
    try {
      const delays = [700, 1200];
      const minDelayMs = vi.fn(() => delays.shift());
      const bot = createBotPlayer({ engine: fakeEngine(), level: getLevel(1600), random: () => 0.99, minDelayMs });
      let done = false;
      bot.chooseMove(FEN, LEGAL).then(() => (done = true));
      await vi.advanceTimersByTimeAsync(699);
      expect(done).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(done).toBe(true);
      done = false;
      bot.chooseMove(FEN, LEGAL).then(() => (done = true));
      await vi.advanceTimersByTimeAsync(1199);
      expect(done).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(done).toBe(true);
      expect(minDelayMs).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('falls back to a random move when the engine fails, and reports it', async () => {
    const engine = { analyze: vi.fn(() => Promise.reject(new Error('no wasm'))), cancel: vi.fn() };
    const onEngineError = vi.fn();
    const bot = createBotPlayer({ engine, level: getLevel(2000), random: () => 0, minDelayMs: 0, onEngineError });
    const move = await bot.chooseMove(FEN, LEGAL);
    expect(move).toEqual({ from: 'e7', to: 'e5', source: 'random' });
    expect(onEngineError).toHaveBeenCalledWith('no wasm');
  });

  it('falls back to random when the engine returns no move', async () => {
    const bot = createBotPlayer({
      engine: fakeEngine({ bestmove: null, lines: [] }),
      level: getLevel(2000),
      random: () => 0,
      minDelayMs: 0,
    });
    expect((await bot.chooseMove(FEN, LEGAL)).source).toBe('random');
  });
});
