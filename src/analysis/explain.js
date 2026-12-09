import { hangingPieces, captureOf, uciToSan } from './tactics.js';
import { PIECE_VALUE } from '../core/material.js';

/**
 * 코치 설명: 템플릿 문장 하나. 우선순위대로 처음 맞는 것을 쓴다 (design.md 4장).
 * 기보 표기(Bxf7 등) 뒤에는 조사를 붙이지 않도록 문장을 짠다.
 */

// 이름, 주격 조사, 목적격 조사
const PIECE = {
  p: ['폰', '이', '을'],
  n: ['나이트', '가', '를'],
  b: ['비숍', '이', '을'],
  r: ['룩', '이', '을'],
  q: ['퀸', '이', '을'],
};

/** 수를 둔 쪽 입장의 메이트 수: 양수면 내가 메이트, 음수면 당하는 쪽, 메이트가 아니면 null */
function mateFor(ev, color) {
  if (ev?.mate == null) return null;
  return color === 'white' ? ev.mate : -ev.mate;
}

/** 이 수로 새로 걸린 기물 (맞교환으로 잡은 기물이 더 비싸거나 같으면 옮긴 기물은 빼고) */
function newlyHanging({ fenBefore, fenAfter, mover, played }) {
  const before = new Set(hangingPieces(fenBefore, mover).map((h) => h.square + h.type));
  const captured = captureOf(fenBefore, played);
  const to = played.slice(2, 4);
  return hangingPieces(fenAfter, mover).filter((h) => {
    if (before.has(h.square + h.type)) return false;
    if (h.square === to && captured && PIECE_VALUE[captured] >= PIECE_VALUE[h.type]) return false;
    return true;
  });
}

/**
 * @param {{
 *   grade: 'best'|'good'|'inaccuracy'|'mistake'|'blunder',
 *   mover?: 'white'|'black', fenBefore?: string|null, fenAfter?: string, played?: string,
 *   before?: { cp, mate, best }, after?: { cp, mate },
 * }} p played·before.best는 UCI
 * @returns {string}
 */
export function explainMove({ grade, mover, fenBefore, fenAfter, played, before, after }) {
  if (grade === 'best') return '최선의 수예요.';
  if (grade === 'good') return '좋은 수예요.';

  const bestSan = fenBefore && before?.best ? uciToSan(fenBefore, before.best) : null;
  if (!bestSan) return '더 좋은 수가 있었어요.';
  const better = `더 좋은 수: ${bestSan}`;

  if (mateFor(before, mover) > 0 && !(mateFor(after, mover) > 0)) return `메이트할 수 있었어요: ${bestSan}`;
  if (mateFor(after, mover) < 0) return `이 수 다음에 상대가 메이트할 수 있어요. ${better}`;

  const hanging = fenAfter && played ? newlyHanging({ fenBefore, fenAfter, mover, played })[0] : null;
  if (hanging) {
    const [name, subj] = PIECE[hanging.type];
    const how = hanging.reason === 'undefended' ? '공짜로 잡힐 수 있어요' : '더 약한 기물에게 잡힐 수 있어요';
    return `${name}${subj} ${how}. ${better}`;
  }

  const missed = captureOf(fenBefore, before.best);
  if (missed && missed !== 'k') {
    const [name, , obj] = PIECE[missed];
    return `${name}${obj} 잡을 수 있었어요: ${bestSan}`;
  }
  return better;
}
