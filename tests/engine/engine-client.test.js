import { describe, it, expect, beforeEach } from 'vitest';
import { EngineClient } from '../../src/engine/engine-client.js';

/** UCI 엔진 흉내. 받은 명령을 기록하고, 테스트가 응답을 보낸다. */
class FakeWorker {
  constructor() {
    this.sent = [];
    this.onmessage = null;
    this.onerror = null;
    this.terminated = false;
  }
  postMessage(cmd) {
    this.sent.push(cmd);
    if (cmd === 'uci') queueMicrotask(() => this.emit('id name Fake\nuciok'));
    if (cmd === 'isready') queueMicrotask(() => this.emit('readyok'));
  }
  emit(text) {
    this.onmessage?.({ data: text });
  }
  terminate() {
    this.terminated = true;
  }
}

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('EngineClient', () => {
  let worker;
  let client;
  beforeEach(() => {
    worker = new FakeWorker();
    client = new EngineClient(() => worker);
  });

  it('init performs the uci handshake and sets options', async () => {
    await client.init({ Hash: 32, MultiPV: 1 });
    expect(worker.sent).toEqual([
      'uci',
      'setoption name Hash value 32',
      'setoption name MultiPV value 1',
      'isready',
    ]);
  });

  it('analyze sends position and go, streams info, resolves on bestmove', async () => {
    await client.init();
    const infos = [];
    const p = client.analyze({ fen: START, depth: 10, onInfo: (l) => infos.push(l) });
    await tick();
    expect(worker.sent.slice(-2)).toEqual([`position fen ${START}`, 'go depth 10']);
    worker.emit('info depth 1 multipv 1 score cp 20 pv e2e4');
    worker.emit('info depth 2 multipv 1 score cp 30 pv e2e4 e7e5');
    worker.emit('bestmove e2e4 ponder e7e5');
    const r = await p;
    expect(infos.map((i) => i.depth)).toEqual([1, 2]);
    expect(r.bestmove).toBe('e2e4');
    expect(r.lines).toEqual([{ depth: 2, multipv: 1, cp: 30, mate: null, pv: ['e2e4', 'e7e5'] }]);
  });

  it('reports scores from white POV when black is to move', async () => {
    await client.init();
    const p = client.analyze({ fen: AFTER_E4, movetime: 100 });
    await tick();
    expect(worker.sent.at(-1)).toBe('go movetime 100');
    worker.emit('info depth 5 multipv 1 score cp 40 pv c7c5');
    worker.emit('bestmove c7c5');
    expect((await p).lines[0].cp).toBe(-40);
  });

  it('cancel stops the running job, resolves it null and ignores its late output', async () => {
    await client.init();
    const infos = [];
    const p1 = client.analyze({ fen: START, depth: 20, onInfo: (l) => infos.push(l) });
    await tick();
    client.cancel();
    expect(worker.sent.at(-1)).toBe('stop');
    worker.emit('info depth 9 multipv 1 score cp 25 pv e2e4');
    const p2 = client.analyze({ fen: AFTER_E4, depth: 5 });
    await tick();
    // 이전 작업의 bestmove가 오기 전에는 새 go를 보내지 않는다
    expect(worker.sent.filter((c) => c.startsWith('go')).length).toBe(1);
    worker.emit('bestmove e2e4');
    expect(await p1).toBeNull();
    expect(infos).toEqual([]);
    await tick();
    expect(worker.sent.slice(-2)).toEqual([`position fen ${AFTER_E4}`, 'go depth 5']);
    worker.emit('info depth 5 multipv 1 score cp 10 pv c7c5');
    worker.emit('bestmove c7c5');
    expect((await p2).bestmove).toBe('c7c5');
  });

  it('cancel resolves queued jobs null without sending them', async () => {
    await client.init();
    const p1 = client.analyze({ fen: START, depth: 20 });
    const p2 = client.analyze({ fen: AFTER_E4, depth: 20 });
    await tick();
    client.cancel();
    worker.emit('bestmove e2e4');
    expect(await p1).toBeNull();
    expect(await p2).toBeNull();
    expect(worker.sent.filter((c) => c.startsWith('position')).length).toBe(1);
  });

  it('jobs requested before init finishes wait for it', async () => {
    const initP = client.init();
    const p = client.analyze({ fen: START, depth: 3 });
    await initP;
    await tick();
    expect(worker.sent.indexOf('isready')).toBeLessThan(worker.sent.indexOf('go depth 3'));
    worker.emit('bestmove e2e4');
    expect((await p).bestmove).toBe('e2e4');
  });

  it('a worker error rejects init and pending jobs', async () => {
    worker.postMessage = (cmd) => worker.sent.push(cmd); // 응답하지 않는 엔진
    const initP = client.init();
    const p = client.analyze({ fen: START, depth: 3 });
    worker.onerror({ message: 'failed to load' });
    await expect(initP).rejects.toThrow('failed to load');
    await expect(p).rejects.toThrow('failed to load');
  });

  it('setOptions waits for the running search, then sets options and syncs', async () => {
    await client.init();
    const p1 = client.analyze({ fen: START, depth: 10 });
    await tick();
    const opts = client.setOptions({ UCI_LimitStrength: true, UCI_Elo: 1600 });
    const p2 = client.analyze({ fen: AFTER_E4, depth: 5 });
    await tick();
    expect(worker.sent).not.toContain('setoption name UCI_Elo value 1600');
    worker.emit('bestmove e2e4');
    await p1;
    await opts;
    const at = worker.sent.indexOf('setoption name UCI_Elo value 1600');
    expect(worker.sent[at - 1]).toBe('setoption name UCI_LimitStrength value true');
    expect(worker.sent.indexOf('isready', at)).toBeGreaterThan(at);
    await tick();
    expect(worker.sent.at(-1)).toBe('go depth 5');
    worker.emit('bestmove c7c5');
    expect((await p2).bestmove).toBe('c7c5');
  });

  it('cancel does not drop queued option changes', async () => {
    await client.init();
    const opts = client.setOptions({ UCI_Elo: 2000 });
    client.cancel();
    await opts;
    expect(worker.sent).toContain('setoption name UCI_Elo value 2000');
  });

  it('newGame sends ucinewgame and waits for readyok', async () => {
    await client.init();
    await client.newGame();
    expect(worker.sent.slice(-2)).toEqual(['ucinewgame', 'isready']);
  });

  it('terminate stops the worker', () => {
    client.terminate();
    expect(worker.terminated).toBe(true);
  });
});
