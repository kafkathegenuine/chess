import { describe, it, expect } from 'vitest';
import { groupChat } from '../../src/ui/chat-groups.js';

const m = (from, at, text = 'x') => ({ from, name: from, text, at });

describe('groupChat', () => {
  it('같은 사람이 이어 쓰면 첫 글만 first', () => {
    const r = groupChat([m('a', 0), m('a', 1000), m('b', 2000)], 'me').filter((x) => x.kind === 'msg');
    expect(r.map((x) => x.first)).toEqual([true, false, true]);
  });
  it('내 글은 mine', () => {
    expect(groupChat([m('me', 0)], 'me').find((x) => x.kind === 'msg').mine).toBe(true);
  });
  it('맨 앞과 10분 넘게 빈 뒤에 시간 줄, 시간 줄 뒤 첫 글은 다시 first', () => {
    const r = groupChat([m('a', 0), m('a', 11 * 60 * 1000)], 'me');
    expect(r.map((x) => x.kind)).toEqual(['time', 'msg', 'time', 'msg']);
    expect(r[3].first).toBe(true);
  });
  it('빈 목록은 빈 배열', () => expect(groupChat([], 'me')).toEqual([]));
});
