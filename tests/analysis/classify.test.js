import { describe, it, expect } from 'vitest';
import { classifyMove, gradeMoves, winFor, GRADES, GRADE_LABEL } from '../../src/analysis/classify.js';
import { setOpeningData, positionKey } from '../../src/analysis/openings.js';
import { GameSession } from '../../src/core/game-session.js';
import { Chess } from 'chess.js';

// 백 승률 w(0~100)가 되는 센티폰 (winPercent의 역함수)
const cpFor = (w) => Math.round(-Math.log(2 / ((w - 50) / 50 + 1) - 1) / 0.00368208);
const ev = (cp, best = null) => ({ cp, mate: null, best });

describe('winFor', () => {
  it('turns a white-POV eval into the given side’s win chance', () => {
    expect(winFor(ev(0), 'white')).toBeCloseTo(50);
    expect(winFor(ev(300), 'black')).toBeCloseTo(100 - winFor(ev(300), 'white'));
    expect(winFor({ cp: null, mate: 2 }, 'white')).toBe(100);
    expect(winFor({ cp: null, mate: -2 }, 'white')).toBe(0);
  });
});

describe('classifyMove', () => {
  const grade = (lossWhite, played = 'a2a3') =>
    classifyMove({ before: ev(0, 'e2e4'), after: ev(cpFor(50 - lossWhite)), mover: 'white', played });

  it('grades by the mover’s win-chance loss', () => {
    expect(grade(0.5)).toBe('best');
    expect(grade(2)).toBe('excellent');
    expect(grade(4)).toBe('good');
    expect(grade(7)).toBe('inaccuracy');
    expect(grade(12)).toBe('mistake');
    expect(grade(17)).toBe('mistake');
    expect(grade(30)).toBe('blunder');
  });

  it('calls the engine’s own move best even if the later eval wobbles', () => {
    expect(grade(8, 'e2e4')).toBe('best');
  });

  it('measures loss from black’s side for black moves', () => {
    const g = classifyMove({ before: ev(0, 'e7e5'), after: ev(300), mover: 'black', played: 'f7f6' });
    expect(g).toBe('blunder');
    const ok = classifyMove({ before: ev(0, 'e7e5'), after: ev(-20), mover: 'black', played: 'c7c5' });
    expect(ok).toBe('best');
  });

  it('treats a missed mate that still wins easily as best or good', () => {
    const g = classifyMove({ before: { cp: null, mate: 3, best: 'd1d8' }, after: ev(1200), mover: 'white', played: 'h2h3' });
    expect(['best', 'excellent', 'good']).toContain(g);
  });

  it('calls a move that lets the opponent force mate a blunder even when already lost', () => {
    // 실제 대국: -17.0에서 Nd7이 최선인데 Rxa5로 메이트 1수를 허용
    const g = classifyMove({ before: ev(1703, 'b8d7'), after: { cp: null, mate: 1 }, mover: 'black', played: 'a8a5' });
    expect(g).toBe('blunder');
  });

  it('grades moves inside a forced mate by how much they hasten or delay it', () => {
    const black = (from, to) => classifyMove({ before: { cp: null, mate: from, best: 'x' }, after: { cp: null, mate: to }, mover: 'black', played: 'y' });
    expect(black(3, 3)).toBe('best'); // 당하는 쪽 최선: 수 그대로
    expect(black(3, 2)).toBe('inaccuracy');
    expect(black(3, 1)).toBe('mistake');
    const white = (from, to) => classifyMove({ before: { cp: null, mate: from, best: 'x' }, after: { cp: null, mate: to }, mover: 'white', played: 'y' });
    expect(white(3, 2)).toBe('best'); // 메이트하는 쪽 최선: 한 수 줄어든다
    expect(white(3, 4)).toBe('excellent');
    expect(white(3, 6)).toBe('good');
  });

  it('does not call a big centipawn loss best just because the game is already decided', () => {
    const g = (after) => classifyMove({ before: ev(2368, 'h5h6'), after: ev(after), mover: 'white', played: 'd2a5' });
    expect(g(2300)).toBe('best');
    expect(g(2100)).toBe('excellent');
    expect(g(1700)).toBe('good');
  });

  it('returns null when an eval is missing', () => {
    expect(classifyMove({ before: null, after: ev(0), mover: 'white', played: 'e2e4' })).toBeNull();
    expect(classifyMove({ before: ev(0), after: null, mover: 'white', played: 'e2e4' })).toBeNull();
  });

  it('has a Korean label for every grade', () => {
    expect(Object.keys(GRADE_LABEL)).toEqual(GRADES);
    expect(GRADE_LABEL.best).toBe('최고');
    expect(GRADE_LABEL.miss).toBe('놓친 수');
  });

  it('calls a best move that gives up a piece brilliant', () => {
    // 룩을 c4로: d5 폰이 공짜로 잡을 수 있다
    const fenBefore = '4k3/8/8/3p4/8/8/8/2R1K3 w - - 0 1';
    const fenAfter = '4k3/8/8/3p4/2R5/8/8/4K3 b - - 1 1';
    const p = { before: ev(300, 'c1c4'), after: ev(300), mover: 'white', played: 'c1c4', fenBefore, fenAfter };
    expect(classifyMove(p)).toBe('brilliant');
    expect(classifyMove({ ...p, before: ev(-300, 'c1c4'), after: ev(-300) })).toBe('best'); // 지는 국면이면 아니다
  });

  it('calls the only good move great', () => {
    const only = { ...ev(100, 'd1h5'), second: { cp: -250, mate: null, move: 'a2a3' } }; // 다른 수는 크게 나빠짐
    expect(classifyMove({ before: only, after: ev(100), mover: 'white', played: 'd1h5' })).toBe('great');
    const many = { ...ev(100, 'd1h5'), second: { cp: 80, mate: null, move: 'a2a3' } }; // 비슷한 대안이 있음
    expect(classifyMove({ before: many, after: ev(100), mover: 'white', played: 'd1h5' })).toBe('best');
    expect(classifyMove({ before: ev(100, 'd1h5'), after: ev(100), mover: 'white', played: 'd1h5' })).toBe('best'); // 후보 정보 없음
    expect(classifyMove({ before: only, after: ev(100), mover: 'white', played: 'd1h5', recapture: true })).toBe('best'); // 되잡기
  });

  it('counts a piece left hanging as a sacrifice for brilliant', () => {
    // h8 룩이 이미 f7 나이트에게 잡힐 수 있는데 지키지 않고 d5
    const fenBefore = 'r1b1kb1r/ppppqNpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 0 5';
    const fenAfter = 'r1b1kb1r/ppp1qNpp/2n2n2/3pp3/2B1P3/8/PPPP1PPP/RNBQK2R w KQkq d6 0 6';
    const p = { before: ev(0, 'd7d5'), after: ev(0), mover: 'black', played: 'd7d5', fenBefore, fenAfter, prevTo: 'f7' };
    expect(classifyMove(p)).toBe('brilliant');
    // 상대가 방금 움직인 기물이 노린 게 아니면(예전부터·디스커버드) 희생이 아니다
    expect(classifyMove({ ...p, prevTo: 'a2' })).toBe('best');
  });

  it('calls failing to punish the opponent’s error a miss', () => {
    const prev = { before: ev(0), after: ev(300) }; // 흑이 크게 실수함
    expect(classifyMove({ before: ev(300, 'd1h5'), after: ev(10), mover: 'white', played: 'a2a3', prev })).toBe('miss');
    // 상대 실수 전보다 훨씬 나빠졌으면 그냥 블런더
    expect(classifyMove({ before: ev(300, 'd1h5'), after: ev(-400), mover: 'white', played: 'a2a3', prev })).toBe('blunder');
  });

  it('marks book moves even before the engine has spoken', () => {
    expect(classifyMove({ before: null, after: null, mover: 'white', played: 'e2e4', book: true })).toBe('book');
  });
});

describe('gradeMoves', () => {
  it('stops calling moves book once the game leaves the opening list', () => {
    const s = new GameSession();
    const c = new Chess();
    for (const san of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'a6', 'Nf3']) {
      const m = c.move(san);
      s.move(m.from, m.to);
    }
    const fens = s.fens;
    // 1~7번째 국면과 (일부러) 마지막 Nf3 뒤 국면을 정석에 넣는다: ...a6에서 벗어났으니 마지막 수도 이론이 아니다
    setOpeningData({ book: [1, 2, 3, 4, 5, 6, 7, 9].map((i) => positionKey(fens[i]).toString(36)).join(',') });
    const evals = fens.map(() => ev(20, 'x'));
    // 처음 6반수는 이론이어도 엔진 등급, 7번째(4.Ng5)부터 이론
    expect(gradeMoves(s.history, evals, fens)).toEqual(['best', 'best', 'best', 'best', 'best', 'best', 'book', 'best', 'best']);
    expect(gradeMoves(s.history, evals, fens, { standardStart: false })[6]).not.toBe('book');
    setOpeningData({});
  });
});
