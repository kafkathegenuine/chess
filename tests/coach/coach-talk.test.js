import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { moveIdea, aboutMyMove, aboutCoachMove, shouldPause, greeting, farewell } from '../../src/coach/coach-talk.js';

/** 수순을 두고 마지막 수와 그 전 국면을 돌려준다 */
function last(...sans) {
  const c = new Chess();
  let fen = c.fen();
  let move = null;
  for (const san of sans) {
    fen = c.fen();
    move = c.move(san);
  }
  return { move, fen, ply: sans.length - 1 };
}
const idea = (...sans) => {
  const { move, fen, ply } = last(...sans);
  return moveIdea(move, fen, ply);
};

describe('moveIdea', () => {
  it('중앙 폰', () => expect(idea('e4').kind).toBe('center'));
  it('기물 꺼내기', () => expect(idea('e4', 'e5', 'Nf3')).toEqual({ kind: 'develop', piece: 'n' }));
  it('피앙케토', () => expect(idea('d4', 'g6', 'e4', 'Bg7').kind).toBe('fianchetto'));
  it('잡기', () => expect(idea('e4', 'd5', 'exd5')).toMatchObject({ kind: 'capture', captured: 'p' }));
  it('캐슬링', () => expect(idea('e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O').kind).toBe('castle'));
  it('체크', () => expect(idea('e4', 'f6', 'Qh5+').kind).toBe('check'));
  it('이른 퀸', () => expect(idea('e4', 'e5', 'Qh5').kind).toBe('early-queen'));
});

describe('말', () => {
  it('좋은 수는 칭찬과 한 일', () => {
    const text = aboutMyMove({ grade: 'best', text: '최고의 수예요.' }, { kind: 'develop', piece: 'n' }, 2);
    expect(text).toMatch(/나이트를 꺼냈네요/);
  });
  it('정석이면 오프닝 이름', () => {
    expect(aboutMyMove({ grade: 'book' }, { kind: 'center' }, 0, 'Modern Defense')).toMatch(/Modern Defense/);
  });
  it('나쁜 수는 이유를 붙인다', () => {
    const text = aboutMyMove({ grade: 'blunder', text: '비숍이 공짜로 잡힐 수 있어요. 더 좋은 수: Nc3' }, { kind: 'other' }, 6);
    expect(text).toMatch(/비숍이 공짜로 잡힐 수 있어요/);
  });
  it('평가 전이면 말하지 않는다', () => expect(aboutMyMove({ grade: null }, { kind: 'other' }, 0)).toBe(''));
  it('코치가 실수하면 기회를 알린다(답은 말하지 않는다)', () => {
    expect(aboutCoachMove('blunder', { kind: 'capture', captured: 'n' }, 3)).toMatch(/실수/);
  });
  it('코치 자기 수는 1인칭', () => expect(aboutCoachMove('best', { kind: 'castle' }, 9)).toMatch(/제 킹/));
  it('같은 국면이면 같은 말(다시 그려도 바뀌지 않는다)', () => {
    expect(aboutCoachMove('good', { kind: 'other' }, 5)).toBe(aboutCoachMove('good', { kind: 'other' }, 5));
  });
  it('큰 실수에서만 멈춘다', () => {
    expect(shouldPause('blunder')).toBe(true);
    expect(shouldPause('mistake')).toBe(true);
    expect(shouldPause('inaccuracy')).toBe(false);
  });
  it('인사와 끝인사', () => {
    expect(greeting('Helen')).toMatch(/Helen/);
    expect(farewell('win')).toMatch(/이겼어요/);
  });
});
