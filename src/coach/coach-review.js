import { classifyMove } from '../analysis/classify.js';
import { explainMove } from '../analysis/explain.js';

/**
 * 코치 화면의 계산(엔진·DOM 없음). fens는 국면 목록(길이 = 수 + 1), history는 수 목록.
 * getEval(fen)은 평가값(백 기준, best는 UCI) 또는 null.
 */

/** @returns {number} 내 마지막 수의 번호(0부터), 없으면 -1 */
export function lastMyMove(history, myColor) {
  for (let i = history.length - 1; i >= 0; i--) if (history[i].color === myColor) return i;
  return -1;
}

/**
 * 평가할 순서: 내 마지막 수의 앞·뒤 국면(등급을 빨리 보여주려고) → 지금 국면(힌트·형세) → 나머지는 뒤에서부터.
 * @returns {string[]} 중복 없는 FEN 목록
 */
export function evalOrder(fens, history, myColor) {
  const order = [];
  const add = (i) => {
    if (i >= 0 && i < fens.length && !order.includes(fens[i])) order.push(fens[i]);
  };
  const mine = lastMyMove(history, myColor);
  if (mine >= 0) {
    add(mine);
    add(mine + 1);
  }
  add(fens.length - 1);
  for (let i = fens.length - 2; i >= 0; i--) add(i);
  return order;
}

function gradeAt(i, fens, history, getEval) {
  return classifyMove({
    before: getEval(fens[i]),
    after: getEval(fens[i + 1]),
    mover: history[i].color,
    played: history[i].lan,
  });
}

/** @returns {Array<string|null>} 수마다 등급, 평가가 모자라면 null */
export function gradesFor(fens, history, getEval) {
  return history.map((_, i) => gradeAt(i, fens, history, getEval));
}

/**
 * 코치 카드에 보일 내용.
 * @returns {{ ply, san, grade: null } | { ply, san, grade, text, best }} 평가 전이면 grade: null
 */
export function feedbackFor(i, fens, history, getEval) {
  const move = history[i];
  const grade = gradeAt(i, fens, history, getEval);
  if (!grade) return { ply: i, san: move.san, grade: null };
  const before = getEval(fens[i]);
  const text = explainMove({
    grade,
    mover: move.color,
    fenBefore: fens[i],
    fenAfter: fens[i + 1],
    played: move.lan,
    before,
    after: getEval(fens[i + 1]),
  });
  return { ply: i, san: move.san, grade, text, best: before.best };
}
