import { Chessground } from 'chessground';
import { getPref } from '../prefs.js';
import { gradeIcon } from './grade-icons.js';

const END_GLYPH = {
  won: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 12l-.7-6.2 3.6 2.7L8 3.6l2.6 4.9 3.6-2.7-.7 6.2z" fill="currentColor"/></svg>',
  lost: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  draw: '<span>½</span>',
};
const END_LABEL = { won: '승리', lost: '패배', draw: '무승부' };

/**
 * chessground 래핑. 게임 규칙은 모르고, GameSession 상태를 그대로 그린다.
 * @param {HTMLElement} el 보드를 넣을 요소 (크기는 CSS로 정한다)
 * @param {{ onMove(from: string, to: string): void }} handlers
 */
export function createBoardView(el, { onMove }) {
  const cg = Chessground(el, {
    coordinates: getPref('showCoords'),
    animation: { enabled: true, duration: 180 },
    highlight: { lastMove: true, check: true },
    premovable: { enabled: false },
    draggable: { showGhost: true },
    movable: {
      free: false,
      showDests: true,
      events: { after: (from, to) => onMove(from, to) },
    },
    drawable: { enabled: true },
  });

  // 오른쪽 클릭으로 화살표·원을 그릴 때 브라우저 메뉴가 뜨지 않게 한다
  const noMenu = (e) => e.preventDefault();
  el.addEventListener('contextmenu', noMenu);

  let orientation = 'white';
  // 수 등급 표시: 기물이 도착한 칸 오른쪽 위 모서리에 등급 아이콘(?!, ?? 등)
  const mark = document.createElement('div');
  mark.className = 'board-mark';
  mark.hidden = true;
  let markAt = null; // { square, grade }

  // 게임 끝 표시: 이긴 킹에 왕관, 진 킹에 빨간 표시, 무승부면 두 킹에 ½ (등급 표시와 같은 자리·크기)
  let endMarks = []; // [{ square, kind: 'won'|'lost'|'draw', el }]

  /** 표시 요소를 칸의 오른쪽 위 모서리에 둔다 */
  function placeAt(node, square) {
    if (node.parentElement !== el) el.append(node); // chessground가 다시 그리면 떨어져 나간다
    const file = square.charCodeAt(0) - 97;
    const rank = Number(square[1]) - 1;
    const col = orientation === 'white' ? file : 7 - file;
    const row = orientation === 'white' ? 7 - rank : rank;
    node.style.left = `${(col + 1) * 12.5}%`;
    node.style.top = `${row * 12.5}%`;
    // 보드 가장자리 칸이면 아이콘이 보드 밖으로 나가지 않게 안쪽으로 당긴다
    node.classList.toggle('edge-right', col === 7);
    node.classList.toggle('edge-top', row === 0);
    node.hidden = false;
  }

  function placeMark() {
    for (const m of endMarks) placeAt(m.el, m.square);
    if (!markAt) {
      mark.hidden = true;
      return;
    }
    placeAt(mark, markAt.square);
  }

  return {
    /**
     * 세션 상태로 보드를 맞춘다.
     * @param {import('../core/game-session.js').GameSession} session
     * @param {{ orientation?: 'white'|'black', interactive?: boolean }} opts
     */
    sync(session, { orientation: o, interactive = true } = {}) {
      if (o) orientation = o;
      queueMicrotask(placeMark);
      const canMove = interactive && session.status === 'ongoing';
      cg.set({
        fen: session.fen,
        orientation,
        turnColor: session.turn,
        check: session.inCheck ? session.turn : false,
        lastMove: session.lastMove ?? undefined,
        movable: {
          color: canMove ? session.turn : undefined,
          dests: canMove ? session.legalDests() : new Map(),
        },
      });
    },
    /** 수 등급 아이콘을 칸에 단다. square나 grade가 없으면 지운다 */
    setMark(square, grade) {
      const next = square && grade ? { square, grade } : null;
      if (next?.square !== markAt?.square || next?.grade !== markAt?.grade) {
        markAt = next;
        mark.innerHTML = next ? gradeIcon(next.grade) : '';
        // 새 표시만 톡 튀어나오게 애니메이션을 다시 건다
        mark.classList.remove('pop');
        void mark.offsetWidth;
        if (next) mark.classList.add('pop');
      }
      placeMark();
    },
    /**
     * 게임 끝 표시. 같은 내용이면 그대로 둔다(다시 튀어나오지 않게). 빈 배열이면 지운다.
     * @param {Array<{ square: string, kind: 'won'|'lost'|'draw' }>} list
     */
    setEndMarks(list) {
      const key = (arr) => arr.map((m) => `${m.square}:${m.kind}`).join(',');
      if (key(list) === key(endMarks)) return placeMark();
      for (const m of endMarks) m.el.remove();
      endMarks = list.map((m) => {
        const node = document.createElement('div');
        node.className = 'board-mark end-mark pop';
        node.innerHTML = `<span class="gi gi-end-${m.kind}" role="img" aria-label="${END_LABEL[m.kind]}">${END_GLYPH[m.kind]}</span>`;
        return { ...m, el: node };
      });
      placeMark();
    },
    /** 힌트용 표시. [{ orig, dest?, brush }] dest가 없으면 칸에 원 */
    setShapes(shapes) {
      cg.setAutoShapes(shapes);
    },
    /** 보드는 그대로 두고 조작만 막는다 (승격 선택 중 폰이 도착 칸에 보이도록) */
    lock() {
      cg.set({ movable: { color: undefined, dests: new Map() } });
    },
    setOrientation(color) {
      orientation = color;
      cg.set({ orientation });
      placeMark();
    },
    get orientation() {
      return orientation;
    },
    destroy() {
      el.removeEventListener('contextmenu', noMenu);
      cg.destroy();
    },
  };
}
