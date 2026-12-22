import { describe, test, expect } from 'vitest';
import { peopleFromPresence, messageFor } from '../../src/net/lobby-people.js';

const meta = (over = {}) => ({ presence_ref: 'r1', nickname: '노아', avatar: { type: 'logo' }, busy: false, room: null, ...over });

describe('peopleFromPresence', () => {
  test('나는 빼고, 닉네임 순으로', () => {
    const state = { me: [meta({ nickname: '나야' })], b: [meta({ nickname: '하늘' })], a: [meta({ nickname: '가람' })] };
    expect(peopleFromPresence(state, 'me').map((p) => p.userId)).toEqual(['a', 'b']);
  });
  test('같은 사람이 여러 번 올렸으면 마지막 것', () => {
    const state = { a: [meta({ nickname: '옛 이름' }), meta({ nickname: '새 이름' })] };
    expect(peopleFromPresence(state, 'me')[0].nickname).toBe('새 이름');
  });
  test('대국 중이면 방을 보이지 않는다', () => {
    const room = { id: 'r', title: '방', full: false, time: '3+2' };
    const state = { a: [meta({ room })], b: [meta({ busy: true, room })] };
    const [a, b] = peopleFromPresence(state, 'me');
    expect(a.room).toEqual(room);
    expect(b.room).toBeNull();
  });
  test('모양이 이상한 상태는 뺀다', () => {
    const state = { a: [{ presence_ref: 'x' }], b: [meta()], c: [] };
    expect(peopleFromPresence(state, 'me').map((p) => p.userId)).toEqual(['b']);
  });
});

describe('messageFor', () => {
  const msg = { from: 'a', to: 'me', data: { t: 'rm-join', roomId: 'r' } };
  test('나에게 온 것은 받는다', () => {
    expect(messageFor(msg, 'me')).toEqual({ from: 'a', data: { t: 'rm-join', roomId: 'r' } });
  });
  test('모두에게 보낸 것도 받는다', () => {
    expect(messageFor({ ...msg, to: null }, 'me')?.from).toBe('a');
  });
  test('남에게 간 것, 내가 보낸 것, 종류 없는 것은 버린다', () => {
    expect(messageFor({ ...msg, to: 'b' }, 'me')).toBeNull();
    expect(messageFor({ ...msg, from: 'me' }, 'me')).toBeNull();
    expect(messageFor({ ...msg, data: {} }, 'me')).toBeNull();
    expect(messageFor(null, 'me')).toBeNull();
  });
});
