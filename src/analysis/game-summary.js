import { winFor } from './classify.js';
import { moveAccuracy } from './analysis-record.js';

/**
 * 게임 리뷰 요약에 쓰는 계산(엔진·DOM 없음): 단계별 정확도, 이번 게임 레이팅, 등급 개수, 결과 창 칩, 코치 요약 말.
 * history: 수 목록({ san, color, lan }), evals: 국면별 평가(백 기준, 길이 = 수 + 1), fens: 국면 목록.
 */

const VALUE = { n: 3, b: 3, r: 5, q: 9 };
/** 양쪽 기물(폰·킹 빼고) 점수 합이 이 아래면 엔딩 */
export const ENDGAME_MATERIAL = 13;
/** 이 반수(0부터) 전까지는 오프닝: 10수 */
export const OPENING_PLIES = 20;

export const PHASES = [
  { id: 'opening', name: '오프닝' },
  { id: 'middle', name: '중반' },
  { id: 'end', name: '엔딩' },
];

/** 국면의 기물 점수 합(폰·킹 제외, 양쪽) */
export function pieceMaterial(fen) {
  const board = fen.split(' ')[0];
  let sum = 0;
  for (const ch of board) sum += VALUE[ch.toLowerCase()] ?? 0;
  return sum;
}

/**
 * 수마다 단계. 한 번 엔딩에 들어가면 끝까지 엔딩.
 * @param {string[]} fens 국면 목록(길이 = 수 + 1)
 * @param {number} [firstPly] 첫 수의 반수 번호(임의 국면에서 시작한 게임은 0이 아닐 수 있다)
 * @returns {Array<'opening'|'middle'|'end'>} 길이 = 수
 */
export function movePhases(fens, firstPly = 0) {
  const out = [];
  let ended = false;
  for (let i = 0; i < fens.length - 1; i++) {
    if (!ended && pieceMaterial(fens[i]) <= ENDGAME_MATERIAL) ended = true;
    out.push(ended ? 'end' : firstPly + i < OPENING_PLIES ? 'opening' : 'middle');
  }
  return out;
}

const round1 = (x) => Math.round(x * 10) / 10;

/**
 * 단계별 정확도(수 정확도 평균). 평가가 모자라거나 그 단계에 둔 수가 없으면 null.
 * @returns {Array<{ id, name, white: number|null, black: number|null }>}
 */
export function phaseAccuracy(history, evals, fens) {
  const phases = movePhases(fens);
  const sums = {};
  for (const p of PHASES) sums[p.id] = { white: [0, 0], black: [0, 0] };
  history.forEach((m, i) => {
    const before = evals[i];
    const after = evals[i + 1];
    if (!before || !after) return;
    const loss = winFor(before, m.color) - winFor(after, m.color);
    const s = sums[phases[i]][m.color];
    s[0] += moveAccuracy(loss);
    s[1] += 1;
  });
  const avg = ([s, n]) => (n ? round1(s / n) : null);
  return PHASES.map((p) => ({ ...p, white: avg(sums[p.id].white), black: avg(sums[p.id].black) }));
}

// 정확도 → 레이팅 어림값(사이는 직선으로). 한 판의 정확도로 보는 대략적인 수준이다
const RATING_TABLE = [
  [0, 100],
  [40, 300],
  [50, 500],
  [60, 800],
  [70, 1100],
  [80, 1500],
  [85, 1750],
  [90, 2050],
  [95, 2450],
  [100, 2900],
];

/** @returns {number|null} 50 단위로 반올림한 이번 게임 레이팅 어림값 */
export function gameRating(accuracy) {
  if (accuracy == null || Number.isNaN(accuracy)) return null;
  const a = Math.max(0, Math.min(100, accuracy));
  for (let k = 1; k < RATING_TABLE.length; k++) {
    const [x1, y1] = RATING_TABLE[k];
    if (a <= x1) {
      const [x0, y0] = RATING_TABLE[k - 1];
      const y = y0 + ((a - x0) / (x1 - x0)) * (y1 - y0);
      return Math.round(y / 50) * 50;
    }
  }
  return RATING_TABLE.at(-1)[1];
}

/** @returns {Record<string, number>} color 쪽 수의 등급별 개수 */
export function gradeCounts(grades, history, color) {
  const out = {};
  history.forEach((m, i) => {
    const g = grades?.[i];
    if (g && m.color === color) out[g] = (out[g] ?? 0) + 1;
  });
  return out;
}

const HIGHLIGHT_ORDER = ['brilliant', 'great', 'best', 'excellent', 'good', 'book'];

/** 결과 창 칩: 좋은 쪽 등급 중 둔 적 있는 것 앞에서 셋 */
export function highlights(counts, max = 3) {
  return HIGHLIGHT_ORDER.filter((g) => counts[g] > 0)
    .slice(0, max)
    .map((g) => ({ grade: g, count: counts[g] }));
}

const moveNo = (i, color) => `${Math.floor(i / 2) + 1}${color === 'white' ? '.' : '...'}`;

/**
 * 리뷰 요약의 코치 한마디.
 * @param {{ history, grades, myColor: 'white'|'black'|null, outcome: 'win'|'loss'|'draw'|null, accuracy: number|null }} p
 *   history의 반수 번호는 0부터(표준 시작). outcome·accuracy는 내 입장.
 */
export function summaryLine({ history, grades, myColor, outcome, accuracy }) {
  if (!myColor) return '수마다 등급을 매겼어요. 복기 시작을 눌러 한 수씩 같이 봐요.';
  const mine = (set) => history.findIndex((m, i) => m.color === myColor && set.includes(grades?.[i]));
  const key = mine(['brilliant']) >= 0 ? mine(['brilliant']) : mine(['great']);
  const worst = mine(['blunder']) >= 0 ? mine(['blunder']) : mine(['miss', 'mistake']);
  const head = { win: '이겼어요! ', loss: '아쉽게 졌어요. ', draw: '무승부예요. ' }[outcome] ?? '';
  const keyText = key >= 0 ? `결정적인 한 수는 ${moveNo(key, myColor)} ${history[key].san}였어요. ` : '';
  let tail;
  if (worst >= 0) tail = `${moveNo(worst, myColor)} ${history[worst].san}에서 흔들렸는데, 복기에서 같이 봐요.`;
  else if (accuracy != null && accuracy >= 90) tail = '큰 실수 없이 깔끔하게 뒀어요.';
  else tail = '복기에서 수마다 다시 봐요.';
  return head + keyText + tail;
}

/** 내 입장 결과: 'win' | 'loss' | 'draw' | null(내 색이 없거나 끝나지 않음) */
export function outcomeFor(result, myColor) {
  if (!myColor) return null;
  if (result === '1/2-1/2') return 'draw';
  if (result === '1-0') return myColor === 'white' ? 'win' : 'loss';
  if (result === '0-1') return myColor === 'black' ? 'win' : 'loss';
  return null;
}
