import { Chess, SQUARES } from 'chess.js';
import { playerName, pgnDate } from './players.js';
import { GameClock, canMate } from './clock.js';
import { cleanTime } from './time-control.js';

const COLOR = { w: 'white', b: 'black' };

function newId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * 한 판의 상태. chess.js를 감싸 수 두기·무르기·종료 판정을 맡는다.
 * DOM을 모른다.
 */
export class GameSession {
  constructor({ id, mode = 'local', myColor = null, botElo = null, opponent = null, startFen = null, createdAt, time = null } = {}) {
    this.id = id ?? newId();
    this.mode = mode;
    this.myColor = myColor;
    this.botElo = botElo;
    this.opponent = opponent; // 온라인 상대: { userId, nickname, avatar }
    this.startFen = startFen;
    this.createdAt = createdAt ?? new Date().toISOString();

    this.time = null; // 시간 설정 '3+2', 제한 없으면 null
    this.clock = null; // GameClock
    if (cleanTime(time)) this.setClock(cleanTime(time));

    this._chess = startFen ? new Chess(startFen) : new Chess();
    this._externalEnd = null; // { termination: 'resign' | 'draw-agreed' | 'abandoned' | null, result }
    this._listeners = new Set();
    this._redo = []; // 무른 수(가장 최근에 무른 수가 끝). 새 수를 두면 비운다
  }

  get fen() {
    return this._chess.fen();
  }

  get turn() {
    return COLOR[this._chess.turn()];
  }

  get history() {
    return this._chess.history({ verbose: true }).map(toMove);
  }

  /** 국면 목록: [시작 국면, 1수 뒤, 2수 뒤, …]. 길이 = 수 개수 + 1 */
  get fens() {
    const h = this._chess.history({ verbose: true });
    return h.length ? [h[0].before, ...h.map((m) => m.after)] : [this.fen];
  }

  get lastMove() {
    const h = this._chess.history({ verbose: true });
    if (!h.length) return null;
    const m = h[h.length - 1];
    return [m.from, m.to];
  }

  get inCheck() {
    return this._chess.inCheck();
  }

  get termination() {
    if (this._externalEnd) return this._externalEnd.termination;
    return this._boardTermination();
  }

  _boardTermination() {
    const c = this._chess;
    if (c.isCheckmate()) return 'checkmate';
    if (c.isStalemate()) return 'stalemate';
    if (c.isInsufficientMaterial()) return 'insufficient';
    if (c.isThreefoldRepetition()) return 'threefold';
    if (c.isDrawByFiftyMoves()) return 'fifty-move';
    return null;
  }

  get status() {
    return this._externalEnd || this._boardTermination() ? 'finished' : 'ongoing';
  }

  get result() {
    if (this._externalEnd) return this._externalEnd.result;
    const t = this.termination;
    if (!t) return '*';
    if (t === 'checkmate') return this.turn === 'white' ? '0-1' : '1-0';
    return '1/2-1/2';
  }

  /** chessground용: 출발 칸 → 도착 칸 목록. 종료 후엔 빈 Map. */
  legalDests() {
    const dests = new Map();
    if (this.status === 'finished') return dests;
    for (const sq of SQUARES) {
      const ms = this._chess.moves({ square: sq, verbose: true });
      if (ms.length) dests.set(sq, [...new Set(ms.map((m) => m.to))]);
    }
    return dests;
  }

  /** 모든 합법 수. 승격은 기물마다 따로. 종료 후엔 빈 배열. */
  legalMoves() {
    if (this.status === 'finished') return [];
    return this._chess.moves({ verbose: true }).map((m) => {
      const out = { from: m.from, to: m.to };
      if (m.promotion) out.promotion = m.promotion;
      return out;
    });
  }

  isPromotion(from, to) {
    if (this.status === 'finished') return false;
    return this._chess
      .moves({ square: from, verbose: true })
      .some((m) => m.to === to && m.promotion);
  }

  /** 시계를 단다. 저장된 값(saved)이 있으면 거기서 이어 간다 */
  setClock(time, saved = null, keepRunning = false) {
    this.time = time;
    this.clock = saved ? GameClock.restore(time, saved, keepRunning) : new GameClock(time);
  }

  /** 시계를 지금 차례에 맞춘다: 첫 수 전이나 끝난 뒤에는 멈춘다. 이어하기로 연 화면도 이것으로 다시 흐르게 한다 */
  runClock() {
    if (!this.clock) return;
    const on = this.status === 'ongoing' && this._chess.history().length > 0;
    this.clock.run(on ? this.turn : null);
  }

  /** color가 시간을 다 썼다: 상대의 승리. 상대가 메이트할 기물이 없으면 무승부 */
  flag(color) {
    const other = color === 'white' ? 'black' : 'white';
    const win = other === 'white' ? '1-0' : '0-1';
    this.endExternally({ termination: 'timeout', result: canMate(this.fen, other) ? win : '1/2-1/2' });
  }

  /**
   * @param {{ remote?: boolean, left?: number }} opts 온라인에서 상대가 둔 수면 remote(시간이 다 됐는지는 상대가 판단), left는 상대가 알려 준 남은 시간
   * @returns 둔 수, 불법이거나 게임이 끝났으면 null
   */
  move(from, to, promotion, { remote = false, left } = {}) {
    if (this.status === 'finished') return null;
    if (!remote && this.clock?.flagged()) {
      this.flag(this.clock.flagged()); // 화면이 알아채기 전에 시간이 끝났다
      return null;
    }
    const first = this._chess.history().length === 0;
    let m;
    try {
      m = this._chess.move({ from, to, promotion: promotion ?? 'q' });
    } catch {
      return null;
    }
    this._redo = [];
    this.clock?.moved(COLOR[m.color], first, left);
    this.runClock();
    this._emit();
    return toMove(m);
  }

  /** @returns 되돌린 수. 첫 수 전이거나 기권·합의 무승부로 끝났으면 null */
  undo() {
    const m = this._undoOne();
    if (m) this._emit();
    return m;
  }

  /** @returns 다시 둔 수. 되돌린 수가 없으면 null */
  redo() {
    const m = this._redoOne();
    if (m) this._emit();
    return m;
  }

  get canRedo() {
    return !this._externalEnd && this._redo.length > 0;
  }

  /** 최대 count수를 한꺼번에 되돌리고 한 번만 알린다. @returns 되돌린 수의 개수 */
  takeBack(count) {
    let n = 0;
    while (n < count && this._undoOne()) n++;
    if (n) this._emit();
    return n;
  }

  /** 되돌린 수를 최대 count수까지 한꺼번에 다시 두고 한 번만 알린다. @returns 다시 둔 수의 개수 */
  replay(count) {
    let n = 0;
    while (n < count && this._redoOne()) n++;
    if (n) this._emit();
    return n;
  }

  _undoOne() {
    if (this._externalEnd) return null;
    const m = this._chess.undo();
    if (!m) return null;
    this._redo.push(m);
    this.clock?.tookBack(COLOR[m.color], this._chess.history().length === 0);
    this.runClock();
    return toMove(m);
  }

  _redoOne() {
    if (!this.canRedo) return null;
    const m = this._redo.pop();
    const first = this._chess.history().length === 0;
    const done = this._chess.move({ from: m.from, to: m.to, promotion: m.promotion });
    this.clock?.moved(COLOR[done.color], first);
    this.runClock();
    return toMove(done);
  }

  resign(color) {
    this.endExternally({ termination: 'resign', result: color === 'white' ? '0-1' : '1-0' });
  }

  agreeDraw() {
    this.endExternally({ termination: 'draw-agreed', result: '1/2-1/2' });
  }

  /** 새 게임을 시작하며 버린 로컬 게임: 결과 없음 */
  abandon() {
    this.endExternally({ termination: 'abandoned', result: '*' });
  }

  /**
   * 판 밖의 이유로 게임을 끝낸다 (기권·합의·중단, 기록 복원, 가져온 게임의 결과).
   * 이미 끝났으면 무시. termination이 null이면 사유를 모르는 종료(가져온 게임).
   */
  endExternally({ termination, result }) {
    if (this.status === 'finished') return;
    this._externalEnd = { termination, result };
    this.runClock(); // 멈춘다
    this._emit();
  }

  pgn() {
    const c = this._chess;
    c.setHeader('Date', pgnDate(this.createdAt));
    c.setHeader('White', playerName(this, 'white'));
    c.setHeader('Black', playerName(this, 'black'));
    // chess.js는 Result 헤더 값을 수 목록 끝에도 붙이므로 기권·합의 무승부도 반영된다
    c.setHeader('Result', this.result);
    return c.pgn();
  }

  on(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _emit() {
    for (const fn of this._listeners) fn(this);
  }
}

export function toMove(m) {
  const out = { san: m.san, from: m.from, to: m.to, color: COLOR[m.color], lan: m.lan };
  if (m.promotion) out.promotion = m.promotion;
  if (m.captured) out.captured = m.captured;
  return out;
}
