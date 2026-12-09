import { describe, it, expect } from 'vitest';
import { GameSession } from '../../src/core/game-session.js';
import { recordFromSession } from '../../src/core/record.js';
import { exportPgn, exportPgns, parsePgns } from '../../src/core/pgn.js';

function recordOf(moves, opts = {}, end) {
  const s = new GameSession(opts);
  for (const m of moves) s.move(m.slice(0, 2), m.slice(2, 4), m[4]);
  if (end) end(s);
  return recordFromSession(s);
}

describe('exportPgn', () => {
  it('writes standard and app headers', () => {
    const r = recordOf(['e2e4', 'e7e5'], { mode: 'bot', myColor: 'white', botElo: 1600 }, (s) => s.resign('black'));
    const pgn = exportPgn(r);
    expect(pgn).toContain('[Result "1-0"]');
    expect(pgn).toContain('[White "Me"]');
    expect(pgn).toContain('[Black "Bot 1600"]');
    expect(pgn).toContain(`[GameId "${r.id}"]`);
    expect(pgn).toContain('[Mode "bot"]');
    expect(pgn).toContain('[BotElo "1600"]');
    expect(pgn).toContain('[MyColor "white"]');
    expect(pgn).toContain('[Termination "resign"]');
    expect(pgn).toContain(`[CreatedAt "${r.createdAt}"]`);
    expect(pgn).toMatch(/\[Date "\d{4}\.\d{2}\.\d{2}"\]/);
    expect(pgn.trimEnd().endsWith('1. e4 e5 1-0')).toBe(true);
  });

  it('omits empty optional headers', () => {
    const pgn = exportPgn(recordOf(['e2e4']));
    expect(pgn).not.toContain('BotElo');
    expect(pgn).not.toContain('MyColor');
    expect(pgn).not.toContain('Termination');
  });

  it('writes eval comments after moves that have them', () => {
    const r = recordOf(['e2e4', 'e7e5', 'g1f3']);
    r.evals = [null, { cp: 17, mate: null }, null, { cp: null, mate: -3 }];
    expect(exportPgn(r)).toContain('1. e4 { [%eval 0.17] } 1... e5 2. Nf3 { [%eval #-3] } *');
  });

  it('writes SetUp/FEN for custom starts', () => {
    const r = recordOf(['a7a8q'], { startFen: '8/P7/8/8/8/8/8/k6K w - - 0 1' });
    const pgn = exportPgn(r);
    expect(pgn).toContain('[SetUp "1"]');
    expect(pgn).toContain('[FEN "8/P7/8/8/8/8/8/k6K w - - 0 1"]');
    expect(pgn).toContain('1. a8=Q');
  });

  it('starts black-first movetext with 1...', () => {
    const r = recordOf(['e7e5'], { startFen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1' });
    expect(exportPgn(r)).toContain('1... e5 *');
  });

  it('exportPgns joins games with a blank line', () => {
    const text = exportPgns([recordOf(['e2e4']), recordOf(['d2d4'])]);
    expect(text.match(/\[Event /g)).toHaveLength(2);
    expect(text).toMatch(/\*\n\n\[Event /);
  });
});

describe('parsePgns', () => {
  it('round-trips our own export including evals and metadata', () => {
    const r = recordOf(['e2e4', 'e7e5'], { mode: 'coach', myColor: 'black', botElo: 800 }, (s) => s.agreeDraw());
    r.evals = [null, { cp: 30, mate: null }, { cp: -5, mate: null }];
    const { records, failed } = parsePgns(exportPgn(r));
    expect(failed).toBe(0);
    expect(records).toHaveLength(1);
    const g = records[0];
    expect(g).toMatchObject({
      id: r.id,
      createdAt: r.createdAt,
      mode: 'coach',
      myColor: 'black',
      botElo: 800,
      status: 'finished',
      result: '1/2-1/2',
      termination: 'draw-agreed',
      grades: [null, null],
    });
    expect(g.evals).toEqual([
      null,
      { cp: 30, mate: null, best: null, pv: [], depth: null },
      { cp: -5, mate: null, best: null, pv: [], depth: null },
    ]);
    expect(g.pgn).toContain('1. e4 e5');
  });

  it('imports a foreign (Lichess-style) PGN as an imported game', () => {
    const text = `[Event "Rated Blitz game"]
[Site "https://lichess.org/abcd"]
[Date "2024.03.05"]
[White "alice"]
[Black "bob"]
[Result "0-1"]
[Termination "Normal"]

1. f3 { [%eval -0.5] } 1... e5 2. g4?? Qh4# 0-1
`;
    const { records, failed } = parsePgns(text);
    expect(failed).toBe(0);
    const g = records[0];
    expect(g.mode).toBe('imported');
    expect(g.myColor).toBeNull();
    expect(g.botElo).toBeNull();
    expect(g.result).toBe('0-1');
    expect(g.termination).toBe('checkmate');
    expect(g.status).toBe('finished');
    const d = new Date(g.createdAt); // Date 헤더는 현지 날짜로 해석
    expect([d.getFullYear(), d.getMonth() + 1, d.getDate()]).toEqual([2024, 3, 5]);
    expect(g.evals[1]).toMatchObject({ cp: -50, mate: null });
    expect(typeof g.id).toBe('string');
  });

  it('splits multiple games, skips broken ones and counts them', () => {
    const text = `[Event "a"]
[Result "*"]

1. e4 (1. d4 d5) 1... e5 *

[Event "broken"]
[Result "*"]

1. e4 e9 *

[Event "c"]
[Result "1-0"]

1. d4 d5 1-0
`;
    const { records, failed } = parsePgns(text.replace(/\n/g, '\r\n'));
    expect(records).toHaveLength(2);
    expect(failed).toBe(1);
    expect(records[0].pgn).toContain('1. e4 e5');
    expect(records[1].result).toBe('1-0');
    expect(records[1].termination).toBeNull();
  });

  it('treats an unfinished imported game as finished with *', () => {
    const { records } = parsePgns('[Event "x"]\n[Result "*"]\n\n1. e4 *\n');
    expect(records[0].status).toBe('finished');
    expect(records[0].result).toBe('*');
  });

  it('returns nothing for empty text', () => {
    expect(parsePgns('   \n')).toEqual({ records: [], failed: 0 });
  });
});
