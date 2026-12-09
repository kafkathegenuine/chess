// 시안 공용: 실제 앱과 같은 chessground로 같은 국면을 그린다. (시안 전용, 앱 코드 아님)
import { Chessground } from 'chessground';
import 'chessground/assets/chessground.base.css';
import 'chessground/assets/chessground.cburnett.css';

export const GAME = {
  fen: 'r2q1rk1/pp3pbp/5np1/2p5/2BpP3/3P4/PPP1QPPP/1NKR3R w - - 0 13',
  lastMove: ['c7', 'c5'],
  moves: ['e4', 'e5', 'Nf3', 'd6', 'Bc4', 'Bg4', 'Nc3', 'g6', 'Nxe5', 'dxe5', 'Qxg4', 'Nf6', 'Qe2', 'Nc6', 'd3', 'Bg7', 'Be3', 'O-O', 'O-O-O', 'Nd4', 'Bxd4', 'exd4', 'Nb1', 'c5'],
  // 각자 잡은 상대 기물
  captured: { white: ['p', 'n', 'b'], black: ['n', 'b'] },
  lead: { white: 1, black: 0 },
  evalWhitePct: 56, // 백 승률 쪽 막대 비율
};

/** 8×8 체크무늬 SVG를 --board-bg 변수로 만든다 (a8은 밝은 칸) */
export function setBoardColors(light, dark) {
  let rects = '';
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) if ((r + f) % 2) rects += `<rect x="${f}" y="${r}" width="1" height="1"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" shape-rendering="crispEdges"><rect width="8" height="8" fill="${light}"/><g fill="${dark}">${rects}</g></svg>`;
  document.documentElement.style.setProperty('--board-bg', `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
}

const ROLE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };

export function mountBoard(el, { fen = GAME.fen, lastMove = GAME.lastMove, coords = true, viewOnly = false } = {}) {
  return Chessground(el, {
    fen,
    lastMove,
    coordinates: coords,
    viewOnly,
    movable: { free: false, color: 'white', dests: new Map() },
    drawable: { enabled: false },
  });
}

/** 잡은 기물: 상대 색 기물 아이콘을 나열한다 */
export function capturedHtml(color) {
  const opp = color === 'white' ? 'black' : 'white';
  return `<span class="cg-wrap captured">${GAME.captured[color]
    .map((p) => `<piece class="${ROLE[p]} ${opp}"></piece>`)
    .join('')}</span>${GAME.lead[color] > 0 ? `<span class="lead">+${GAME.lead[color]}</span>` : ''}`;
}

export function movePairs(moves = GAME.moves) {
  const pairs = [];
  for (let i = 0; i < moves.length; i += 2) pairs.push([i / 2 + 1, moves[i], moves[i + 1] ?? '']);
  return pairs;
}

// 1.5px 선 아이콘 (24 그리드)
const P = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 010 10h-3"/>',
  redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9a5 5 0 000 10h3"/>',
  flip: '<path d="M8 4v16M8 4L4.5 7.5M8 4l3.5 3.5"/><path d="M16 20V4M16 20l-3.5-3.5M16 20l3.5-3.5"/>',
  flag: '<path d="M6 21V4"/><path d="M6 4h11l-2.5 4L17 12H6"/>',
  draw: '<circle cx="12" cy="12" r="8"/><path d="M12 4v16"/>',
  more: '<circle cx="5.5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="18.5" cy="12" r="1.2" fill="currentColor"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z"/>',
};

export function icon(name) {
  return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name]}</svg>`;
}

/** data-icon="undo" 같은 자리에 아이콘을 채운다 */
export function fillIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)));
}

/** 시안끼리 오가는 작은 전환기 (시안 화면 밖 요소) */
export function mockSwitcher(current) {
  const nav = document.createElement('nav');
  nav.setAttribute('style', 'position:fixed;right:12px;bottom:12px;z-index:50;display:flex;gap:4px;padding:4px;border-radius:999px;background:rgba(120,120,120,.25);backdrop-filter:blur(6px);font:12px system-ui');
  nav.innerHTML = ['d', 'e', 'f']
    .map(
      (k) =>
        `<a href="./${k}.html" style="padding:4px 10px;border-radius:999px;text-decoration:none;color:inherit;${k === current ? 'background:rgba(255,255,255,.7);color:#000' : ''}">${k.toUpperCase()}</a>`,
    )
    .join('');
  document.body.append(nav);
}
