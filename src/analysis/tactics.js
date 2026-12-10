import { Chess, SQUARES } from 'chess.js';
import { PIECE_VALUE } from '../core/material.js';

/**
 * chess.js로 계산하는 간단한 전술 판정. 코치 설명의 근거로만 쓴다(핀·엑스레이는 보지 않는다).
 */

const SIDE = { white: 'w', black: 'b' };

/**
 * color 쪽 기물 중 상대에게 잡힐 수 있는 것: 지키는 기물이 없거나, 더 싼 기물에게 공격받는 것.
 * 보통 color가 방금 수를 둔 뒤(상대 차례)의 국면에서 부른다.
 * @returns {Array<{ square: string, type: 'p'|'n'|'b'|'r'|'q', reason: 'undefended'|'cheaper' }>} 비싼 기물부터
 */
export function hangingPieces(fen, color) {
  const chess = new Chess(fen);
  const me = SIDE[color];
  const them = me === 'w' ? 'b' : 'w';
  const out = [];
  for (const square of SQUARES) {
    const piece = chess.get(square);
    if (!piece || piece.color !== me || piece.type === 'k') continue;
    const attackers = chess.attackers(square, them);
    if (!attackers.length) continue;
    const value = PIECE_VALUE[piece.type];
    // 킹은 지키는 기물이 있으면 잡을 수 없으니 가장 비싼 공격자로 친다
    const cheapest = Math.min(...attackers.map((sq) => (chess.get(sq).type === 'k' ? 100 : PIECE_VALUE[chess.get(sq).type])));
    if (!chess.attackers(square, me).length) out.push({ square, type: piece.type, reason: 'undefended' });
    else if (cheapest < value) out.push({ square, type: piece.type, reason: 'cheaper' });
  }
  return out.sort((a, b) => PIECE_VALUE[b.type] - PIECE_VALUE[a.type]);
}

function tryMove(fen, uci) {
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' });
  } catch {
    return null;
  }
}

/** @returns {'p'|'n'|'b'|'r'|'q'|null} 그 수로 잡는 기물 */
export function captureOf(fen, uci) {
  return tryMove(fen, uci)?.captured ?? null;
}

/** @returns {string|null} "Nxe5" */
export function uciToSan(fen, uci) {
  return tryMove(fen, uci)?.san ?? null;
}

/**
 * 이 수로 새로 걸린 mover 쪽 기물 (맞교환으로 잡은 기물이 더 비싸거나 같으면 옮긴 기물은 빼고)
 * @returns 비싼 기물부터
 */
export function newlyHanging({ fenBefore, fenAfter, mover, played }) {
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
 * 희생: 이 수 뒤에 폰보다 비싼 기물(나이트 이상)이 상대에게 잡힐 수 있다. '탁월' 판정에 쓴다.
 * 두 가지:
 *   - 이 수로 새로 걸린 기물 (newlyHanging)
 *   - 상대가 방금 움직인 기물(prevTo 칸)이 직접 노린 기물을 지키지 않고 내줌 (예: 프라이드 리버의 ...d5로 h8 룩)
 * 그 전부터 걸려 있던 기물이나, 길이 열려서 걸린 기물(디스커버드)을 내버려 두는 것은 치지 않는다.
 * 방금 잡은 기물보다 싸거나 같은 기물이 다시 잡히는 것(맞교환)과 체크를 피하는 수도 뺀다.
 * @param {{ fenBefore, fenAfter, mover, played, prevTo?: string }} p prevTo: 상대 직전 수가 도착한 칸
 */
export function isSacrifice({ fenBefore, fenAfter, mover, played, prevTo }) {
  if (new Chess(fenBefore).inCheck()) return false;
  const big = (h) => PIECE_VALUE[h.type] >= 3;
  if (newlyHanging({ fenBefore, fenAfter, mover, played }).some(big)) return true;
  if (!prevTo) return false;
  const after = new Chess(fenAfter);
  const them = SIDE[mover] === 'w' ? 'b' : 'w';
  const wasHanging = new Set(hangingPieces(fenBefore, mover).map((h) => h.square + h.type));
  return hangingPieces(fenAfter, mover).some(
    (h) => big(h) && wasHanging.has(h.square + h.type) && after.attackers(h.square, them).includes(prevTo),
  );
}
