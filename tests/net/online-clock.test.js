import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// 두 사람(white, black)의 online-game.js를 따로 불러 메모리로 잇는다
const net = { online: new Set(), ready: new Set(), delay: 0, peers: {} };
globalThis.window ??= new EventTarget();
globalThis.location ??= { hash: '' };

async function person(id) {
  vi.resetModules();
  const handlers = new Map();
  const store = new Map();
  vi.doMock('../../src/net/lobby.js', () => ({
    onMessage: (t, fn) => handlers.set(t, fn),
    sendTo: (to, t, data) => {
      if (!net.ready.has(id)) return;
      const msg = JSON.parse(JSON.stringify(data));
      setTimeout(() => net.ready.has(to) && net.peers[to].handlers.get(t)?.(msg, id), net.delay);
    },
    setBusy: () => {},
    isOnline: (u) => net.online.has(u),
    getStatus: () => (net.ready.has(id) ? 'ready' : 'connecting'),
  }));
  vi.doMock('../../src/storage/games-repo.js', () => ({
    saveGame: async (r) => (store.set(r.id, r), r),
    getGame: async (g) => store.get(g) ?? null,
    deleteGame: async (g) => store.delete(g),
    getOngoingGame: async () => null,
  }));
  vi.doMock('../../src/router.js', () => ({ navigate: () => {} }));
  vi.doMock('../../src/ui/dialog.js', () => ({ openModal: () => new Promise(() => {}), button: () => ({}) }));
  vi.doMock('../../src/ui/toast.js', () => ({ showToast: () => {} }));
  vi.doMock('../../src/ui/portrait.js', () => ({ avatarPortrait: () => '' }));
  const game = await import('../../src/net/online-game.js');
  game.startOnline();
  net.peers[id] = { handlers, store, game };
  return net.peers[id];
}

let w;
let b;
const wait = (ms) => vi.advanceTimersByTimeAsync(ms);
async function start(time) {
  const at = new Date().toISOString();
  await w.game.beginOnlineGame({ id: 'g', myColor: 'white', opponent: { userId: 'black' }, createdAt: at, time });
  await b.game.beginOnlineGame({ id: 'g', myColor: 'black', opponent: { userId: 'white' }, createdAt: at, time });
  for (const p of [w, b]) p.s = p.game.attach({ id: 'g' }); // 화면이 쓰는 세션
  await wait(500);
}

beforeEach(async () => {
  vi.useFakeTimers();
  net.online = new Set(['white', 'black']);
  net.ready = new Set(['white', 'black']);
  net.delay = 200;
  w = await person('white');
  b = await person('black');
});
afterEach(() => vi.useRealTimers());

describe('온라인 시계', () => {
  it('둔 사람이 자기 남은 시간을 알려 전달 지연이 시간을 깎지 않는다', async () => {
    await start('3+2');
    w.s.move('e2', 'e4');
    await wait(200); // 흑에게 도착: 여기서부터 흑의 시간
    await wait(10_000);
    b.s.move('e7', 'e5');
    await wait(200);
    expect(b.s.clock.left.black).toBe(172_000);
    expect(w.s.clock.left.black).toBe(172_000);
  });

  it('시간을 다 쓰면 양쪽 모두 시간 초과로 끝난다', async () => {
    await start('1+0');
    w.s.move('e2', 'e4');
    await wait(61_000);
    for (const p of [w, b]) expect([p.s.termination, p.s.result]).toEqual(['timeout', '1-0']);
  });

  it('상대가 창을 닫고 사라져도 시간이 다 되면 이긴다', async () => {
    await start('1+0');
    w.s.move('e2', 'e4');
    await wait(200);
    net.online.delete('black');
    net.ready.delete('black');
    await wait(61_000);
    expect(w.s.status).toBe('ongoing'); // 마지막 순간의 수를 잠깐 기다린다
    await wait(3000);
    expect([w.s.termination, w.s.result]).toEqual(['timeout', '1-0']);
  });

  it('끊긴 쪽이 나면 상대를 지게 하지 않고, 다시 만나 상대가 둔 수와 시계를 받는다', async () => {
    await start('1+0');
    w.s.move('e2', 'e4');
    await wait(1200);
    net.ready.delete('white'); // 백의 연결이 끊긴 사이
    b.s.move('e7', 'e5'); // 흑이 뒀다(전달되지 않는다)
    await wait(90_000 - 60_000);
    expect(b.s.status).toBe('ongoing');
    await wait(28_000);
    net.ready.add('white');
    w.handlers.get('user-join')({}, 'black');
    b.handlers.get('user-join')({}, 'white');
    await wait(800);
    expect(w.s.history.length).toBe(2);
    expect(w.s.status).toBe('ongoing');
    expect(Math.abs(w.s.clock.remaining('white') - b.s.clock.remaining('white'))).toBeLessThan(500);
  });

  it('시계가 없는 대국은 예전 그대로', async () => {
    await start(null);
    w.s.move('e2', 'e4');
    await wait(600_000);
    expect([w.s.status, b.s.history.length, b.s.clock]).toEqual(['ongoing', 1, null]);
  });
});
