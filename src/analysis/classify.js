import { evalToWhiteWin } from './winrate.js';
import { isSacrifice, captureOf } from './tactics.js';
import { isBookPosition } from './openings.js';

/**
 * 수 등급 10가지 (좋은 것부터). 기본은 수를 둔 쪽의 승률(0~100)이 얼마나 떨어졌는지로 정하고,
 * 앞뒤 사정을 보고 이론·탁월·매우 좋음·놓친 수로 바꾼다 (기준값은 시작값, 플레이하며 조정).
 *
 *   이론      정석(오프닝 목록)에 있는 국면이 되는 수. 게임 처음부터 정석을 벗어나지 않은 동안만,
 *             그리고 처음 몇 수(BOOK_FROM_PLY)는 엔진 등급으로 둔다(chess.com 표시에 가깝게)
 *   탁월 !!   최고의 수이면서 나이트 이상의 기물을 내주는 수 (이미 다 이긴 국면·분명히 지는 국면은 빼고)
 *   매우 좋음 ! 최고의 수인데 두 번째 후보로 두면 승률이 크게 떨어지는 수(버티는 수가 하나뿐). 되잡기는 빼고
 *   최고      엔진의 최선의 수, 또는 손실 1 이하
 *   훌륭함    손실 3 미만
 *   좋음      손실 5 미만
 *   부정확 ?! 손실 10 미만
 *   실수 ?    손실 20 미만
 *   놓친 수   상대가 크게 실수했는데 그 이득을 대부분 돌려준 수 (상대 실수 전보다 나빠지지는 않음)
 *   블런더 ?? 손실 20 이상
 * '매우 좋음'은 평가값에 두 번째 후보(second)가 있어야 판정한다(분석·코치는 후보 2개를 본다).
 *
 * 승률은 이미 승부가 난 국면(±10 이상, 메이트)에서 0·100에 붙어 버려 손실로는 수를 가릴 수 없다. 그래서
 *   - 메이트를 피할 수 있었는데 당하게 만든 수는 블런더(Lichess의 '메이트를 피할 수 없게 됨'과 같다)
 *   - 이미 메이트를 당하는 중이면 메이트를 앞당긴 만큼, 메이트하는 중이면 늦춘 만큼 깎는다
 *   - 승부가 난 국면에서 최선이 아닌 수는 잃은 센티폰 만큼 훌륭함·좋음으로 (승률이 거의 안 변하니 그보다 나쁘게는 안 본다)
 */
export const GRADES = ['brilliant', 'great', 'book', 'best', 'excellent', 'good', 'inaccuracy', 'mistake', 'miss', 'blunder'];
export const GRADE_LABEL = {
  brilliant: '탁월',
  great: '매우 좋음',
  book: '이론',
  best: '최고',
  excellent: '훌륭함',
  good: '좋음',
  inaccuracy: '부정확',
  mistake: '실수',
  miss: '놓친 수',
  blunder: '블런더',
};
/** 실수 쪽 등급(코치의 '다시 두기' 대상) */
export const BAD_GRADES = new Set(['mistake', 'miss', 'blunder']);

const OPPONENT_ERROR = 10; // 상대 수의 손실이 이만큼이면 실수 이상
const GREAT_GAP = 15;
const BRILLIANT_MIN_WIN = 40; // 희생 뒤 승률이 이 아래면(분명히 불리) 탁월이 아니다 // 최선과 두 번째 후보의 승률 차이가 이만큼이면 '버티는 수가 하나뿐'
export const BOOK_FROM_PLY = 6; // 이 반수(0부터)부터 이론 표시: 1~3수는 엔진 등급으로
const MISS_LOSS = 7; // 응징하지 못하고 잃은 승률
const MISS_SLACK = 3; // 상대 실수 전 승률보다 이만큼 더 떨어지면 놓친 수가 아니라 그냥 나쁜 수

/** @returns {number} color 쪽의 승률 0~100 */
export function winFor(ev, color) {
  const w = evalToWhiteWin(ev);
  return color === 'white' ? w : 100 - w;
}

/** 수를 둔 쪽 입장의 메이트 수: 양수면 내가 메이트, 음수면 당하는 쪽, 메이트가 아니면 null */
function mateFor(ev, color) {
  if (ev?.mate == null) return null;
  return color === 'white' ? ev.mate : -ev.mate;
}

/** 수를 둔 쪽 입장의 센티폰(메이트면 null) */
function cpFor(ev, color) {
  if (ev?.mate != null || ev?.cp == null) return null;
  return color === 'white' ? ev.cp : -ev.cp;
}

const DECIDED_CP_EXCELLENT = 150; // 승부가 난 국면에서 이만큼 잃으면 훌륭함
const DECIDED_CP_GOOD = 400; // 이만큼 잃으면 좋음

/**
 * 메이트·승부가 난 국면의 등급. 승률 손실로 가릴 수 없는 경우만 등급을 돌려주고, 아니면 null.
 * 메이트 수는 엔진 표기(수를 둘 차례인 쪽의 수 단위)라서, 최선으로 두면
 * 메이트하는 쪽은 한 수 줄고(N → N-1), 당하는 쪽은 그대로다(N → N).
 */
function decidedGrade(before, after, mover) {
  const mb = mateFor(before, mover);
  const ma = mateFor(after, mover);
  // 메이트를 피할 수 있었는데(지금 메이트를 당하는 국면이 아니었는데) 피할 수 없게 만든 수
  if (ma != null && ma < 0 && !(mb != null && mb < 0)) return 'blunder';
  // 이미 메이트를 당하는 중: 앞당긴 수만큼
  if (mb != null && mb < 0 && ma != null && ma < 0) {
    const sooner = -mb - -ma;
    if (sooner <= 0) return 'best';
    return sooner === 1 ? 'inaccuracy' : 'mistake';
  }
  // 메이트하는 중이고 여전히 메이트: 늦춘 수만큼
  if (mb != null && mb > 0 && ma != null && ma > 0) {
    const later = ma - (mb - 1);
    if (later <= 0) return 'best';
    return later <= 2 ? 'excellent' : 'good';
  }
  return null;
}

/** 승부가 난 국면(승률이 거의 안 변함)에서 센티폰을 많이 잃은 수는 '최고'가 아니다 */
function decidedCpGrade(before, after, mover) {
  const cb = cpFor(before, mover);
  const ca = cpFor(after, mover);
  if (cb == null || ca == null) return null;
  const lost = cb - ca;
  if (lost >= DECIDED_CP_GOOD) return 'good';
  if (lost >= DECIDED_CP_EXCELLENT) return 'excellent';
  return null;
}

/** 승률 손실로 보는 기본 등급(승부가 난 국면은 위 두 함수가 보충) */
function baseGrade(before, after, mover, played) {
  if (before.best && before.best === played) return 'best';
  const decided = decidedGrade(before, after, mover);
  if (decided) return decided;
  const loss = winFor(before, mover) - winFor(after, mover);
  if (loss <= 1) return decidedCpGrade(before, after, mover) ?? 'best';
  if (loss < 3) return 'excellent';
  if (loss < 5) return 'good';
  if (loss < 10) return 'inaccuracy';
  if (loss < 20) return 'mistake';
  return 'blunder';
}

/**
 * 수 하나의 등급.
 * @param {{
 *   before: { cp, mate, best }|null, after: { cp, mate }|null, mover: 'white'|'black', played: string,
 *   book?: boolean,
 *   prev?: { before: object|null, after: object|null } | null,
 *   fenBefore?: string, fenAfter?: string, prevTo?: string, recapture?: boolean,
 * }} p
 *   before.best·played는 UCI. book: 정석 국면이 되는 수인지.
 *   prev: 바로 앞 상대 수의 앞뒤 평가(놓친 수 판정). fenBefore·fenAfter·prevTo(상대 직전 수의 도착 칸): 희생 판정(탁월).
 *   recapture: 상대가 방금 잡은 칸에서 되잡는 수('매우 좋음'에서 뺀다).
 * @returns {string|null} 평가가 없으면 null
 */
export function classifyMove({ before, after, mover, played, book = false, prev = null, fenBefore, fenAfter, prevTo, recapture = false }) {
  if (book) return 'book'; // 정석은 평가 없이도 안다
  if (!before || !after) return null;
  const grade = baseGrade(before, after, mover, played);
  const winBefore = winFor(before, mover);
  const winAfter = winFor(after, mover);

  // 상대가 바로 앞 수에서 크게 실수했는지
  let opponentErred = false;
  let winBeforeError = null; // 상대 실수 전 나의 승률
  if (prev?.before && prev?.after) {
    const opp = mover === 'white' ? 'black' : 'white';
    opponentErred = winFor(prev.before, opp) - winFor(prev.after, opp) >= OPPONENT_ERROR;
    winBeforeError = winFor(prev.before, mover);
  }

  if (grade === 'best') {
    if (fenBefore && fenAfter && winAfter >= BRILLIANT_MIN_WIN && winBefore < 95 && isSacrifice({ fenBefore, fenAfter, mover, played, prevTo })) {
      return 'brilliant';
    }
    const second = before.second;
    if (second && !recapture && second.move !== played && winBefore - winFor(second, mover) >= GREAT_GAP) return 'great';
    return 'best';
  }

  const loss = winBefore - winAfter;
  if (opponentErred && loss >= MISS_LOSS && winAfter >= winBeforeError - MISS_SLACK) return 'miss';
  return grade;
}

/** 기물을 잡는 수인지(국면을 모르면 false) */
const isCapture = (fen, lan) => Boolean(fen && captureOf(fen, lan));

/**
 * 게임 전체의 등급. 코치 모드와 게임 분석이 함께 쓴다.
 * @param {Array<{ color, lan }>} history 수 목록
 * @param {Array<object|null>} evals 국면별 평가(길이 = 수 + 1)
 * @param {string[]} [fens] 국면 목록(길이 = 수 + 1). 없으면 이론·탁월은 판정하지 않는다
 * @param {{ standardStart?: boolean }} [opts] 표준 시작 국면에서 시작한 게임만 이론을 본다
 * @returns {Array<string|null>}
 */
export function gradeMoves(history, evals, fens = null, { standardStart = true } = {}) {
  let inBook = Boolean(fens) && standardStart;
  return history.map((m, i) => {
    inBook = inBook && isBookPosition(fens[i + 1]);
    return classifyMove({
      before: evals[i],
      after: evals[i + 1],
      mover: m.color,
      played: m.lan,
      book: inBook && i >= BOOK_FROM_PLY,
      prev: i > 0 ? { before: evals[i - 1], after: evals[i] } : null,
      fenBefore: fens?.[i],
      fenAfter: fens?.[i + 1],
      prevTo: i > 0 ? history[i - 1].lan.slice(2, 4) : undefined,
      // 되잡기: 상대가 방금 잡은 칸에서 다시 잡는 수
      recapture:
        i > 0 &&
        isCapture(fens?.[i - 1], history[i - 1].lan) &&
        isCapture(fens?.[i], m.lan) &&
        m.lan.slice(2, 4) === history[i - 1].lan.slice(2, 4),
    });
  });
}
