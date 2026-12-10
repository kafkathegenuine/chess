import { describe, it, expect } from 'vitest';
import { GameSession } from '../../src/core/game-session.js';
import { recordFromSession, sessionFromRecord, SCHEMA_VERSION } from '../../src/core/record.js';

function play(s, moves) {
  for (const m of moves) s.move(m.slice(0, 2), m.slice(2, 4), m[4]);
}

describe('recordFromSession', () => {
  it('builds a record with design-doc fields', () => {
    const s = new GameSession({ mode: 'bot', myColor: 'black', botElo: 1200 });
    play(s, ['e2e4', 'e7e5']);
    const r = recordFromSession(s);
    expect(r).toMatchObject({
      id: s.id,
      schemaVersion: SCHEMA_VERSION,
      createdAt: s.createdAt,
      mode: 'bot',
      botElo: 1200,
      myColor: 'black',
      status: 'ongoing',
      result: '*',
      termination: null,
      startFen: null,
      evals: [null, null, null],
      grades: [null, null],
      analysis: { state: 'none', depth: null, engine: null, accuracy: null },
      coach: { retries: 0 },
    });
    expect(r.pgn).toContain('1. e4 e5');
    expect(typeof r.updatedAt).toBe('string');
  });

  it('keeps existing evals and grades for unchanged plies', () => {
    const s = new GameSession();
    play(s, ['e2e4']);
    const prev = { ...recordFromSession(s), evals: [{ cp: 20 }, { cp: 30 }], grades: ['best'] };
    play(s, ['e7e5']);
    const r = recordFromSession(s, prev);
    expect(r.evals).toEqual([{ cp: 20 }, { cp: 30 }, null]);
    expect(r.grades).toEqual(['best', null]);
  });

  it('slices evals after undo', () => {
    const s = new GameSession();
    play(s, ['e2e4', 'e7e5']);
    const prev = { ...recordFromSession(s), evals: [{ cp: 1 }, { cp: 2 }, { cp: 3 }], grades: ['good', 'best'] };
    s.undo();
    const r = recordFromSession(s, prev);
    expect(r.evals).toEqual([{ cp: 1 }, { cp: 2 }]);
    expect(r.grades).toEqual(['good']);
  });

  it('drops evals and grades from the first ply that differs from prev', () => {
    const s = new GameSession();
    play(s, ['e2e4', 'e7e5']);
    const prev = { ...recordFromSession(s), evals: [{ cp: 1 }, { cp: 2 }, { cp: 3 }], grades: ['good', 'best'] };
    s.undo();
    play(s, ['c7c5']); // 같은 길이, 다른 수
    const r = recordFromSession(s, prev);
    expect(r.evals).toEqual([{ cp: 1 }, { cp: 2 }, null]);
    expect(r.grades).toEqual(['good', null]);
  });

  it('keeps prev analysis and coach fields', () => {
    const s = new GameSession({ mode: 'coach', myColor: 'white', botElo: 800 });
    const prev = { ...recordFromSession(s), coach: { retries: 3 } };
    expect(recordFromSession(s, prev).coach).toEqual({ retries: 3 });
  });
});

describe('sessionFromRecord', () => {
  it('round-trips moves, metadata and id', () => {
    const s = new GameSession({ mode: 'bot', myColor: 'white', botElo: 400 });
    play(s, ['e2e4', 'e7e5', 'g1f3']);
    const back = sessionFromRecord(recordFromSession(s));
    expect(back.id).toBe(s.id);
    expect(back.createdAt).toBe(s.createdAt);
    expect(back.mode).toBe('bot');
    expect(back.myColor).toBe('white');
    expect(back.botElo).toBe(400);
    expect(back.history.map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3']);
    expect(back.fen).toBe(s.fen);
  });

  it('restores promotions', () => {
    const s = new GameSession({ startFen: '8/P7/8/8/8/8/8/k6K w - - 0 1' });
    s.move('a7', 'a8', 'n');
    const back = sessionFromRecord(recordFromSession(s));
    expect(back.history[0].san).toBe('a8=N');
    expect(back.startFen).toBe('8/P7/8/8/8/8/8/k6K w - - 0 1');
  });

  it('restores resignation', () => {
    const s = new GameSession();
    play(s, ['e2e4']);
    s.resign('black');
    const back = sessionFromRecord(recordFromSession(s));
    expect(back.status).toBe('finished');
    expect(back.termination).toBe('resign');
    expect(back.result).toBe('1-0');
  });

  it('restores agreed draws and abandoned games', () => {
    const d = new GameSession();
    play(d, ['e2e4']);
    d.agreeDraw();
    expect(sessionFromRecord(recordFromSession(d)).termination).toBe('draw-agreed');

    const a = new GameSession();
    play(a, ['e2e4']);
    a.abandon();
    const back = sessionFromRecord(recordFromSession(a));
    expect(back.termination).toBe('abandoned');
    expect(back.result).toBe('*');
    expect(back.status).toBe('finished');
  });

  it('restores checkmate from the moves alone', () => {
    const s = new GameSession();
    play(s, ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    const back = sessionFromRecord(recordFromSession(s));
    expect(back.termination).toBe('checkmate');
    expect(back.result).toBe('0-1');
  });
});

describe('GameSession.abandon', () => {
  it('ends the game with result * and blocks undo', () => {
    const s = new GameSession();
    play(s, ['e2e4']);
    s.abandon();
    expect(s.status).toBe('finished');
    expect(s.termination).toBe('abandoned');
    expect(s.result).toBe('*');
    expect(s.undo()).toBeNull();
  });
});

describe('온라인 기록', () => {
  it('상대 정보와 채팅을 이어받는다', () => {
    const opponent = { userId: 'u1', nickname: '상대', avatar: { type: 'logo' } };
    const s = new GameSession({ mode: 'online', myColor: 'white', opponent });
    const first = { ...recordFromSession(s), chat: [{ mine: true, text: '안녕', at: 1 }] };
    s.move('e2', 'e4');
    const next = recordFromSession(s, first);
    expect(next.opponent).toEqual(opponent);
    expect(next.chat).toEqual(first.chat);
    expect(sessionFromRecord(next).opponent).toEqual(opponent);
  });

  it('채팅이 없으면 필드를 만들지 않는다', () => {
    expect('chat' in recordFromSession(new GameSession())).toBe(false);
  });
});
