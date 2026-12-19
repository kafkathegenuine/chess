import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { explainMove } from '../../src/analysis/explain.js';

const ev = (cp, best = null) => ({ cp, mate: null, best });

/** 처음(또는 fen)부터 SAN 수를 두고, 마지막 수 직전·직후 국면과 그 수(UCI)를 돌려준다 */
function lastMove(sans, fen) {
  const c = fen ? new Chess(fen) : new Chess();
  sans.slice(0, -1).forEach((m) => c.move(m));
  const fenBefore = c.fen();
  const m = c.move(sans.at(-1));
  return { fenBefore, fenAfter: c.fen(), played: m.lan };
}

describe('explainMove', () => {
  it('praises best and good moves briefly', () => {
    expect(explainMove({ grade: 'best' })).toBe('최고의 수예요.');
    expect(explainMove({ grade: 'book' })).toBe('정석(이론)에 있는 수예요.');
    expect(explainMove({ grade: 'good' })).toBe('좋은 수예요.');
  });

  it('points out a missed mate first', () => {
    // 백 Rd8# 대신 h3
    const pos = lastMove(['h3'], '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
    const text = explainMove({ grade: 'mistake', mover: 'white', ...pos, before: { cp: null, mate: 1, best: 'd1d8' }, after: ev(900) });
    expect(text).toBe('메이트할 수 있었어요: Rd8#');
  });

  it('warns when the move allows mate', () => {
    const pos = lastMove(['f3', 'e5', 'g4']); // 다음에 Qh4#
    const text = explainMove({ grade: 'blunder', mover: 'white', ...pos, before: ev(-60, 'e2e4'), after: { cp: null, mate: -1 } });
    expect(text).toBe('이 수 다음에 상대가 메이트할 수 있어요. 더 좋은 수: e4');
  });

  it('says the mate could have been delayed when it was already coming', () => {
    const pos = lastMove(['f3', 'e5', 'g4']);
    const text = explainMove({ grade: 'mistake', mover: 'white', ...pos, before: { cp: null, mate: -3, best: 'e2e4' }, after: { cp: null, mate: -1 } });
    expect(text).toBe('메이트를 더 늦출 수 있었어요. 더 좋은 수: e4');
  });

  it('names a piece left hanging with the right particle', () => {
    const pos = lastMove(['e4', 'e5', 'Nf3', 'Nc6', 'Ng5']); // 나이트를 퀸 d8이 그냥 잡는다
    const text = explainMove({ grade: 'mistake', mover: 'white', ...pos, before: ev(30, 'f1c4'), after: ev(-280) });
    expect(text).toBe('나이트가 공짜로 잡힐 수 있어요. 더 좋은 수: Bc4');
  });

  it('does not call a fair trade a hanging piece', () => {
    const pos = lastMove(['d4', 'Nf6', 'Bg5', 'd6', 'Bxf6']); // 비숍이 나이트를 잡고 다시 잡힐 수 있지만 맞교환
    const text = explainMove({ grade: 'inaccuracy', mover: 'white', ...pos, before: ev(30, 'b1d2'), after: ev(-10) });
    expect(text).toBe('더 좋은 수: Nd2');
  });

  it('mentions a capture the best move would have made', () => {
    const pos = lastMove(['e4', 'e5', 'Nf3', 'a6', 'a3']); // e5 폰이 공짜인데 a3
    const text = explainMove({ grade: 'inaccuracy', mover: 'white', ...pos, before: ev(120, 'f3e5'), after: ev(30) });
    expect(text).toBe('폰을 잡을 수 있었어요: Nxe5');
  });

  it('works for black moves too', () => {
    const pos = lastMove(['e4', 'e5', 'Nf3', 'Qg5']); // 흑 퀸을 나이트가 그냥 잡는다
    const text = explainMove({ grade: 'blunder', mover: 'black', ...pos, before: ev(-20, 'b8c6'), after: ev(900) });
    expect(text).toBe('퀸이 공짜로 잡힐 수 있어요. 더 좋은 수: Nc6');
  });

  it('falls back to a plain hint without a best move', () => {
    expect(explainMove({ grade: 'mistake', mover: 'white', before: ev(0), after: ev(-200), fenBefore: null })).toBe(
      '더 좋은 수가 있었어요.',
    );
  });
});
