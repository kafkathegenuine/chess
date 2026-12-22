import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { GameSession } from '../../src/core/game-session.js';
import { recordFromSession, sessionFromRecord } from '../../src/core/record.js';
import { exportPgn, parsePgns } from '../../src/core/pgn.js';
import { canMate } from '../../src/core/clock.js';
import { cleanTime, timeLabel, formatClock } from '../../src/core/time-control.js';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());
const wait = (s) => vi.advanceTimersByTime(s * 1000);
const left = (s) => [s.clock.remaining('white') / 1000, s.clock.remaining('black') / 1000];

describe('time-control', () => {
  it('쓸 수 있는 시간만 받는다', () => {
    expect(cleanTime('3+2')).toBe('3+2');
    for (const bad of [null, undefined, 3, '', '0+5', '181+0', '3+61', '3', '3+2x', {}]) expect(cleanTime(bad)).toBeNull();
  });
  it('글자', () => {
    expect([timeLabel('3+2'), timeLabel('10+0'), timeLabel(null)]).toEqual(['3분 | 2초', '10분', '제한 없음']);
    expect([180_000, 179_001, 65_000, 20_000, 19_950, 9400, 0, 3_900_000].map(formatClock)).toEqual(['3:00', '3:00', '1:05', '0:20', '0:20.0', '0:09.4', '0:00.0', '1:05:00']);
  });
});

describe('대국 시계', () => {
  it('첫 수부터 흐르고, 둘 때마다 추가 시간을 받는다', () => {
    const s = new GameSession({ time: '3+2' });
    wait(30);
    expect(left(s)).toEqual([180, 180]);
    s.move('e2', 'e4'); // 첫 수: 쓴 시간도 추가 시간도 없다
    wait(10);
    expect(left(s)).toEqual([180, 170]);
    s.move('e7', 'e5');
    wait(5);
    expect(left(s)).toEqual([175, 172]);
  });

  it('무르는 동안에도 시간은 흐르고, 무른 수로 받은 추가 시간은 돌려준다', () => {
    const s = new GameSession({ time: '3+2' });
    s.move('e2', 'e4');
    wait(10);
    s.move('e7', 'e5'); // 흑 172
    wait(5);
    s.takeBack(1);
    expect(left(s)).toEqual([175, 170]);
    wait(1);
    expect(left(s)).toEqual([175, 169]);
    s.replay(1);
    expect(left(s)).toEqual([175, 171]);
  });

  it('시간이 다 되면 둘 수 없고 진다', () => {
    const s = new GameSession({ time: '1+0' });
    s.move('e2', 'e4');
    wait(60);
    expect(s.clock.flagged()).toBe('black');
    expect(s.move('e7', 'e5')).toBeNull();
    expect([s.status, s.termination, s.result]).toEqual(['finished', 'timeout', '1-0']);
    wait(5);
    expect(left(s)).toEqual([60, 0]);
  });

  it('상대가 메이트할 기물이 없으면 시간이 다 돼도 무승부', () => {
    const s = new GameSession({ time: '1+0', startFen: '4k3/8/8/8/8/8/4q3/K6N b - - 0 1' });
    s.flag('black');
    expect(s.result).toBe('1/2-1/2');
    expect(canMate('4k3/8/8/8/8/8/P7/K7 w - - 0 1', 'white')).toBe(true);
    expect(canMate('4k3/8/8/8/8/8/8/KBN5 w - - 0 1', 'white')).toBe(true);
    expect(canMate('4k3/8/8/8/8/8/P7/K7 w - - 0 1', 'black')).toBe(false);
  });

  it('메이트로 끝나면 멈추고, 무르면 다시 흐른다', () => {
    const s = new GameSession({ time: '1+0' });
    for (const [a, b] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) s.move(a, b);
    wait(30);
    expect(left(s)).toEqual([60, 60]);
    s.takeBack(1);
    wait(1);
    expect(left(s)).toEqual([60, 59]);
  });

  it('상대가 알려 준 남은 시간을 따르되, 지연 이상으로 늘려 주지는 않는다', () => {
    const s = new GameSession({ time: '3+2' });
    s.move('e2', 'e4');
    wait(10);
    s.move('e7', 'e5', undefined, { remote: true, left: 173_000 });
    expect(left(s)[1]).toBe(173);
    s.move('d2', 'd4');
    s.move('d7', 'd5', undefined, { remote: true, left: 9_999_000 });
    expect(left(s)[1]).toBe(178); // 173 + 2 + 3
  });
});

describe('기록', () => {
  const play = (mode) => {
    const s = new GameSession({ mode, myColor: 'white', time: '3+2' });
    s.move('e2', 'e4');
    wait(10);
    return recordFromSession(s);
  };
  it('봇·로컬은 멈춘 채 되살아나 화면을 열면 흐른다', () => {
    const r = play('bot');
    wait(100);
    const s = sessionFromRecord(r);
    expect(left(s)).toEqual([180, 170]);
    s.runClock();
    wait(1);
    expect(left(s)).toEqual([180, 169]);
  });
  it('온라인은 자리를 비운 동안에도 흐른다', () => {
    const r = play('online');
    wait(100);
    expect(left(sessionFromRecord(r))).toEqual([180, 70]);
  });
  it('시계가 없는 대국의 기록에는 시간이 없다', () => {
    const r = recordFromSession(new GameSession());
    expect('time' in r || 'clock' in r).toBe(false);
    expect(sessionFromRecord(r).clock).toBeNull();
  });
  it('PGN으로 내보냈다 가져와도 시간 설정과 시간 초과가 남는다', () => {
    const s = new GameSession({ mode: 'bot', botElo: 800, myColor: 'white', time: '3+2' });
    s.move('e2', 'e4');
    s.flag('black');
    const pgn = exportPgn(recordFromSession(s));
    expect(pgn).toContain('[TimeControl "180+2"]');
    expect(parsePgns(pgn).records[0]).toMatchObject({ time: '3+2', termination: 'timeout', result: '1-0' });
  });
});
