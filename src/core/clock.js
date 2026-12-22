import { parseTime } from './time-control.js';

const LAG_SLACK_MS = 3000; // 상대가 보낸 남은 시간이 내 계산보다 이만큼까지는 많아도 받는다(전달 지연)

/**
 * 체스 시계. 한쪽만 흐르고, 흐르는 쪽은 Date.now()로 계산한다(타이머가 늦어도 어긋나지 않게).
 * 백이 첫 수를 둘 때까지는 멈춰 있다: 판이 열리는 동안 시간이 닳지 않는다(그래서 첫 수에는 추가 시간도 없다).
 * 수·무르기에 맞춰 움직이는 것은 GameSession이 한다.
 */
export class GameClock {
  /** @param {string} time '3+2' */
  constructor(time) {
    const { minutes, increment } = parseTime(time);
    this.base = minutes * 60_000;
    this.increment = increment * 1000;
    this.left = { white: this.base, black: this.base };
    this.side = null; // 흐르는 쪽
    this.since = 0;
  }

  /** 남은 시간. 다 쓰고도 흐르면 음수(얼마나 지났는지) */
  raw(color, now = Date.now()) {
    return this.left[color] - (this.side === color ? Math.max(0, now - this.since) : 0);
  }

  remaining(color, now = Date.now()) {
    return Math.max(0, this.raw(color, now));
  }

  /** 시간을 다 쓴 쪽. 없으면 null */
  flagged(now = Date.now()) {
    return this.side && this.raw(this.side, now) <= 0 ? this.side : null;
  }

  /** 이제부터 side의 시간이 흐른다. null이면 멈춘다 */
  run(side, now = Date.now()) {
    if (this.side) this.left[this.side] = this.remaining(this.side, now);
    this.side = side;
    this.since = now;
  }

  /**
   * color가 한 수를 뒀다: 추가 시간을 더한다.
   * @param {number} [reported] 온라인: 상대가 알려 준 (추가 시간까지 더한) 남은 시간. 전달이 늦은 만큼을 돌려준다
   */
  moved(color, first, reported, now = Date.now()) {
    const max = this.left[color] + (first ? 0 : this.increment) + LAG_SLACK_MS; // left는 이 차례가 시작될 때의 시간
    this.run(null, now);
    if (!first) this.left[color] += this.increment;
    if (Number.isFinite(reported)) this.left[color] = Math.max(0, Math.min(reported, max));
  }

  /** color의 수를 물렀다: 그 수로 받은 추가 시간만 돌려준다(쓴 시간은 돌아오지 않는다). 무르자마자 지지 않게 1초는 남긴다 */
  tookBack(color, first, now = Date.now()) {
    this.run(null, now);
    if (!first) this.left[color] = Math.max(Math.min(this.left[color], 1000), this.left[color] - this.increment);
  }

  /** 다른 쪽이 알고 있는 시간으로 맞춘다(온라인: 다시 만났을 때) */
  adopt(left, now = Date.now()) {
    for (const c of ['white', 'black']) {
      if (Number.isFinite(left?.[c]) && left[c] >= 0) this.left[c] = left[c];
    }
    this.since = now;
  }

  toJSON(now = Date.now()) {
    return { white: this.remaining('white', now), black: this.remaining('black', now), side: this.side, at: now };
  }

  /**
   * 저장한 시계를 되살린다.
   * @param {boolean} keepRunning 저장한 뒤로도 계속 흐른 것으로 볼지(온라인). 아니면 멈춘 채로 둔다
   */
  static restore(time, saved, keepRunning = false) {
    const c = new GameClock(time);
    c.adopt(saved);
    if (keepRunning && (saved?.side === 'white' || saved?.side === 'black') && Number.isFinite(saved.at)) {
      c.side = saved.side;
      c.since = saved.at;
    }
    return c;
  }
}

/** 이 색이 혼자 힘으로 메이트할 기물이 있는지. 킹만, 또는 킹과 나이트·비숍 하나면 없다(이때 상대가 시간을 다 써도 무승부) */
export function canMate(fen, color) {
  const board = fen.split(' ')[0];
  const mine = board.replace(color === 'white' ? /[^PNBRQ]/g : /[^pnbrq]/g, '').toLowerCase();
  return /[pqr]/.test(mine) || mine.length > 1;
}
