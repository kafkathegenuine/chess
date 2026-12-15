import { Chessground } from 'chessground';
import { getPref } from '../prefs.js';
import { gradeIcon } from './grade-icons.js';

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

  function placeMark() {
    if (!markAt) {
      mark.hidden = true;
      return;
    }
    if (mark.parentElement !== el) el.append(mark); // chessground가 다시 그리면 떨어져 나간다
    const file = markAt.square.charCodeAt(0) - 97;
    const rank = Number(markAt.square[1]) - 1;
    const col = orientation === 'white' ? file : 7 - file;
    const row = orientation === 'white' ? 7 - rank : rank;
    mark.style.left = `${(col + 1) * 12.5}%`;
    mark.style.top = `${row * 12.5}%`;
    // 보드 가장자리 칸이면 아이콘이 보드 밖으로 나가지 않게 안쪽으로 당긴다
    mark.classList.toggle('edge-right', col === 7);
    mark.classList.toggle('edge-top', row === 0);
    mark.hidden = false;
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
