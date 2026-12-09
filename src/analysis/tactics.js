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
