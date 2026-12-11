import { describe, it, expect } from 'vitest';
import { compareMoves, parseLan, cleanChat, CHAT_MAX, cleanLobbyMessage, mergeLobbyChat, pickPartner } from '../../src/net/sync.js';

describe('compareMoves', () => {
  it('같은 수 목록', () => expect(compareMoves(['e2e4'], ['e2e4'])).toBe('same'));
  it('빈 목록끼리', () => expect(compareMoves([], [])).toBe('same'));
  it('상대가 더 많이 뒀다', () => expect(compareMoves(['e2e4'], ['e2e4', 'e7e5'])).toBe('remote-ahead'));
  it('내가 더 많이 뒀다', () => expect(compareMoves(['e2e4', 'e7e5'], ['e2e4'])).toBe('local-ahead'));
  it('중간에 다르면 충돌', () => expect(compareMoves(['e2e4', 'e7e5'], ['e2e4', 'c7c5', 'g1f3'])).toBe('conflict'));
});

describe('parseLan', () => {
  it('보통 수', () => expect(parseLan('g1f3')).toEqual({ from: 'g1', to: 'f3' }));
  it('승격', () => expect(parseLan('e7e8q')).toEqual({ from: 'e7', to: 'e8', promotion: 'q' }));
  it('잘못된 값', () => {
    expect(parseLan('e9e8')).toBeNull();
    expect(parseLan(null)).toBeNull();
    expect(parseLan('e2e4x')).toBeNull();
  });
});

describe('cleanChat', () => {
  it('앞뒤 공백을 지운다', () => expect(cleanChat('  안녕  ')).toBe('안녕'));
  it('줄바꿈·제어 문자는 공백으로', () => expect(cleanChat('a\nb\u0000c')).toBe('a b c'));
  it('길이를 자른다', () => expect(cleanChat('x'.repeat(500))).toHaveLength(CHAT_MAX));
  it('빈 값은 빈 문자열', () => {
    expect(cleanChat(null)).toBe('');
    expect(cleanChat('   ')).toBe('');
  });
});

describe('로비 채팅', () => {
  const msg = (id, at, extra = {}) => ({ id, from: 'u1', name: '닉', text: `t${id}`, at, ...extra });

  it('올바른 메시지만 받는다', () => {
    expect(cleanLobbyMessage(msg('a', 1))).toEqual(msg('a', 1));
    expect(cleanLobbyMessage(msg('a', 1, { text: '   ' }))).toBeNull();
    expect(cleanLobbyMessage(msg('a', 'x'))).toBeNull();
    expect(cleanLobbyMessage(msg('', 1))).toBeNull();
    expect(cleanLobbyMessage(null)).toBeNull();
  });

  it('이름과 글자 수를 자른다', () => {
    const m = cleanLobbyMessage(msg('a', 1, { name: 'n'.repeat(50), text: 'x'.repeat(500) }));
    expect(m.name).toHaveLength(20);
    expect(m.text).toHaveLength(CHAT_MAX);
  });

  it('id로 중복을 없애고 시간순으로 합친다', () => {
    const merged = mergeLobbyChat([msg('b', 2), msg('c', 3)], [msg('a', 1), msg('b', 2)]);
    expect(merged.map((m) => m.id)).toEqual(['a', 'b', 'c']);
  });

  it('최근 keep개만 남긴다', () => {
    const many = Array.from({ length: 10 }, (_, i) => msg(`m${i}`, i));
    expect(mergeLobbyChat(many, [], 3).map((m) => m.id)).toEqual(['m7', 'm8', 'm9']);
  });
});

describe('pickPartner', () => {
  it('pairs seekers in id order and lets the first of a pair start', () => {
    expect(pickPartner('a', [])).toBeNull();
    expect(pickPartner('a', ['b'])).toEqual({ partner: 'b', initiate: true });
    expect(pickPartner('b', ['a'])).toEqual({ partner: 'a', initiate: false });
    expect(pickPartner('c', ['a', 'b'])).toBeNull();
    expect(pickPartner('d', ['c', 'b', 'a'])).toEqual({ partner: 'c', initiate: false });
  });
});
