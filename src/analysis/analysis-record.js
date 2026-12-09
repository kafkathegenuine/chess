import { Chess } from 'chess.js';
import { classifyMove, winFor } from './classify.js';

/**
 * 기록의 평가값(evals)에서 등급·정확도·분석 상태를 만든다. 코치 모드와 게임 분석이 함께 쓴다.
 */

export const ENGINE_NAME = 'sf19-lite';

/** 수 정확도 0~100 (Lichess 공식). loss = 수를 둔 쪽의 승률 손실 */
export function moveAccuracy(loss) {
  const a = 103.1668 * Math.exp(-0.04354 * Math.max(0, loss)) - 3.1669;
  return Math.min(100, Math.max(0, a));
}

/** 끝난 국면(메이트·스테일메이트·기물 부족)은 엔진 없이 점수를 매긴다. 아니면 null */
export function terminalEval(fen) {
  const c = new Chess(fen);
  if (c.isCheckmate()) return { cp: c.turn() === 'w' ? -10000 : 10000, mate: null, best: null, pv: [], depth: 0 };
  if (c.isStalemate() || c.isInsufficientMaterial()) return { cp: 0, mate: null, best: null, pv: [], depth: 0 };
  return null;
}

const round1 = (x) => Math.round(x * 10) / 10;

/**
 * @param {object} record
 * @param {Array<{ color, lan }>} history 수 목록
 * @param {Array<object|null>} evals 국면별 평가(길이 = 수 + 1)
 * @returns {object} evals·grades·analysis를 채운 새 기록
 */
export function withAnalysis(record, history, evals) {
  const grades = history.map((m, i) =>
    classifyMove({ before: evals[i], after: evals[i + 1], mover: m.color, played: m.lan }),
  );
  const known = evals.filter(Boolean);
  const state = known.length === evals.length ? 'complete' : known.length ? 'partial' : 'none';
  const depths = known.map((e) => e.depth).filter((d) => d > 0);

  let accuracy = null;
  if (state === 'complete' && history.length) {
    const sums = { white: [0, 0], black: [0, 0] };
    history.forEach((m, i) => {
      const loss = winFor(evals[i], m.color) - winFor(evals[i + 1], m.color);
      sums[m.color][0] += moveAccuracy(loss);
      sums[m.color][1] += 1;
    });
    const avg = ([s, n]) => (n ? round1(s / n) : null);
    accuracy = { white: avg(sums.white), black: avg(sums.black) };
  }

  return {
    ...record,
    evals,
    grades,
    analysis: {
      ...record.analysis,
      state,
      depth: depths.length ? Math.min(...depths) : (record.analysis?.depth ?? null),
      engine: ENGINE_NAME,
      accuracy,
    },
  };
}
