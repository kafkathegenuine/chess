import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// 로비를 흉내 낸다: 보낸 메시지를 sent에 모으고, handlers로 받은 메시지를 흘려 넣는다
const lobby = vi.hoisted(() => ({ handlers: new Map(), sent: [], self: 'me', online: new Set(), roomInfo: null }));
vi.mock('../../src/net/lobby.js', () => ({
  onMessage: (t, fn) => lobby.handlers.set(t, fn),
  sendTo: (to, t, data) => lobby.sent.push({ to, t, ...data }),
  setRoomInfo: (info) => (lobby.roomInfo = info),
  getSelfId: () => lobby.self,
  getPeople: () => [],
  onPeopleChange: () => () => {},
  findPerson: () => null,
  isOnline: (id) => lobby.online.has(id),
  publicName: (n, id) => n || `Guest-${id}`,
}));
const begin = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('../../src/net/online-game.js', () => ({ beginOnlineGame: begin }));
vi.mock('../../src/game-start.js', () => ({ closeOngoingGame: async () => true }));
vi.mock('../../src/profile.js', () => ({ getProfile: () => ({ nickname: '나', avatar: { type: 'logo' } }) }));
const prefs = vi.hoisted(() => ({ timeOnline: null }));
vi.mock('../../src/prefs.js', () => ({ getPref: (k) => prefs[k], setPref: (k, v) => (prefs[k] = v) }));
vi.mock('../../src/router.js', () => ({ navigate: () => {} }));
vi.mock('../../src/ui/toast.js', () => ({ showToast: () => {} }));

globalThis.window ??= new EventTarget(); // startRooms가 내 프로필 변경을 듣는다
globalThis.location ??= { hash: '' };
const rooms = await import('../../src/net/rooms.js');
rooms.startRooms();
const recv = (t, data, from) => lobby.handlers.get(t)(data, from);
const sentOf = (t) => lobby.sent.filter((m) => m.t === t);

beforeEach(() => {
  vi.useFakeTimers();
  lobby.sent.length = 0;
  lobby.online = new Set(['guest', 'host']);
  begin.mockClear();
});
afterEach(() => {
  rooms.leaveRoom();
  vi.useRealTimers();
});

describe('방장', () => {
  it('방을 만들면 목록에 올리고, 손님이 들어오면 꽉 찼다고 알린다', async () => {
    await rooms.createRoom();
    const id = rooms.getRoom().id;
    expect(lobby.roomInfo).toEqual({ id, title: '나님의 방', full: false, time: null });
    recv('rm-join', { roomId: id }, 'guest');
    expect(lobby.roomInfo.full).toBe(true);
    expect(sentOf('rm-state')[0]).toMatchObject({ to: 'guest', roomId: id, hostColor: 'random' });
  });

  it('시간을 바꾸면 목록·손님에게 알리고 시작 신호에 담는다', async () => {
    await rooms.createRoom();
    const id = rooms.getRoom().id;
    recv('rm-join', { roomId: id }, 'guest');
    rooms.setHostTime('3+2');
    expect(lobby.roomInfo.time).toBe('3+2');
    expect(sentOf('rm-state').at(-1).time).toBe('3+2');
    await rooms.startRoomGame();
    expect(sentOf('rm-start')[0].time).toBe('3+2');
    expect(begin.mock.calls[0][0].time).toBe('3+2');
    recv('rm-started', { gameId: sentOf('rm-start')[0].gameId }, 'guest');
    prefs.timeOnline = null;
  });

  it('꽉 찬 방에 다른 사람이 오면 거절', async () => {
    await rooms.createRoom();
    const id = rooms.getRoom().id;
    recv('rm-join', { roomId: id }, 'guest');
    recv('rm-join', { roomId: id }, 'other');
    expect(sentOf('rm-deny')).toEqual([{ to: 'other', t: 'rm-deny', roomId: id, reason: 'full' }]);
  });

  it('이 탭이 닫은 방에 들어오려 하면 없어졌다고 답한다', async () => {
    await rooms.createRoom();
    const id = rooms.getRoom().id;
    rooms.leaveRoom();
    recv('rm-join', { roomId: id }, 'guest');
    expect(sentOf('rm-deny')).toEqual([{ to: 'guest', t: 'rm-deny', roomId: id, reason: 'gone' }]);
  });

  it('모르는 방(내 다른 탭의 방일 수 있다)이면 답하지 않는다', () => {
    recv('rm-join', { roomId: 'other-tab-room' }, 'guest');
    expect(sentOf('rm-deny')).toEqual([]);
  });

  it('시작: 손님 색은 반대, 답이 올 때까지 다시 보낸다', async () => {
    await rooms.createRoom();
    const id = rooms.getRoom().id;
    recv('rm-join', { roomId: id }, 'guest');
    rooms.setHostColor('black');
    await rooms.startRoomGame();
    expect(rooms.getRoom()).toBeNull();
    expect(begin).toHaveBeenCalledWith(expect.objectContaining({ myColor: 'black' }));
    const start = sentOf('rm-start')[0];
    expect(start.color).toBe('white');
    vi.advanceTimersByTime(3100);
    expect(sentOf('rm-start')).toHaveLength(3);
    recv('rm-started', { gameId: start.gameId }, 'guest');
    vi.advanceTimersByTime(10000);
    expect(sentOf('rm-start')).toHaveLength(3);
  });

  it('답이 없어도 몇 번만 보낸다', async () => {
    await rooms.createRoom();
    recv('rm-join', { roomId: rooms.getRoom().id }, 'guest');
    await rooms.startRoomGame();
    vi.advanceTimersByTime(60000);
    expect(sentOf('rm-start')).toHaveLength(6);
  });
});

describe('손님', () => {
  async function joinAsGuest(hostColor = 'white') {
    await rooms.joinRoom('host', 'r1');
    expect(sentOf('rm-join')).toEqual([{ to: 'host', t: 'rm-join', roomId: 'r1' }]);
    recv('rm-state', { roomId: 'r1', title: '방', hostColor }, 'host');
  }

  it('들어가면 방장이 정한 색의 반대가 내 색', async () => {
    await joinAsGuest('white');
    expect(rooms.getRoom()).toMatchObject({ id: 'r1', role: 'guest' });
    expect(rooms.myColorIn()).toBe('black');
  });

  it('시작을 받으면 답하고 대국을 연다. 다시 온 시작에는 답만 한다', async () => {
    await joinAsGuest();
    const start = { roomId: 'r1', gameId: 'g1', color: 'black', createdAt: '2026-01-01T00:00:00Z' };
    await recv('rm-start', start, 'host');
    await recv('rm-start', start, 'host');
    expect(begin).toHaveBeenCalledTimes(1);
    expect(begin).toHaveBeenCalledWith(expect.objectContaining({ id: 'g1', myColor: 'black' }));
    expect(sentOf('rm-started')).toHaveLength(2);
  });

  it('다른 사람이 보낸 시작은 무시', async () => {
    await joinAsGuest();
    await recv('rm-start', { roomId: 'r1', gameId: 'g2', color: 'black' }, 'other');
    expect(begin).not.toHaveBeenCalled();
  });

  it('내 다른 탭이 들어간 방의 소식에는 나간다고 답하지 않는다', () => {
    recv('rm-state', { roomId: 'r9', title: '방', hostColor: 'white' }, 'host');
    expect(sentOf('rm-leave')).toEqual([]);
    expect(rooms.getRoom()).toBeNull();
  });

  it('기다리다 그만둔 방이 뒤늦게 받아 주면 나간다고 알린다', async () => {
    await rooms.joinRoom('host', 'r7');
    vi.advanceTimersByTime(8000);
    recv('rm-state', { roomId: 'r7', title: '방', hostColor: 'white' }, 'host');
    expect(sentOf('rm-leave')).toEqual([{ to: 'host', t: 'rm-leave', roomId: 'r7' }]);
  });

  it('방장이 답하지 않으면 그만 기다린다', async () => {
    await rooms.joinRoom('host', 'r1');
    expect(rooms.joiningRoomId()).toBe('r1');
    vi.advanceTimersByTime(8000);
    expect(rooms.joiningRoomId()).toBeNull();
  });
});

describe('다른 게임', () => {
  it('봇·코치·로컬 게임을 시작하면 방에서 나간다', async () => {
    await rooms.createRoom();
    window.dispatchEvent(new Event('game-starting'));
    expect(rooms.getRoom()).toBeNull();
    expect(lobby.roomInfo).toBeNull();
  });
});
