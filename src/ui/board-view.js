import { Chessground } from 'chessground';
import { getPref } from '../prefs.js';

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

  return {
    /**
     * 세션 상태로 보드를 맞춘다.
     * @param {import('../core/game-session.js').GameSession} session
     * @param {{ orientation?: 'white'|'black', interactive?: boolean }} opts
     */
    sync(session, { orientation: o, interactive = true } = {}) {
      if (o) orientation = o;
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
