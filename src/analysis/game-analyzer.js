import { buildPositions } from '../core/replay.js';
import { terminalEval, withAnalysis } from './analysis-record.js';

/**
 * 저장된 게임 전체 분석 (design.md 4장).
 * - evals에서 비어 있는(null) 국면만 처음부터 차례로 채운다.
 * - 국면 하나를 채울 때마다 저장하므로 중간에 멈춰도 다음에 이어서 분석한다.
 * - 끝나면 등급·정확도가 채워진 기록을 돌려준다. stop()으로 멈추면 null.
 */
export function createGameAnalyzer({ engine, depth = 16, save, onProgress }) {
  let stopped = false;
  let searching = false;

  async function run(record) {
    const { history, positions } = buildPositions(record);
    const evals = positions.map((_, i) => record.evals?.[i] ?? null);
    let current = withAnalysis(record, history, evals);
    const total = evals.length;
    let done = evals.filter(Boolean).length;

    for (let i = 0; i < total; i++) {
      if (stopped) return null;
      if (evals[i]) continue;
      let ev = terminalEval(positions[i].fen);
      if (!ev) {
        searching = true;
        const res = await engine.analyze({ fen: positions[i].fen, depth }).finally(() => {
          searching = false;
        });
        if (stopped) return null;
        const line = res?.lines?.[0];
        if (!line) return null; // 다른 곳에서 엔진을 취소함: 저장된 데까지만
        ev = { cp: line.cp, mate: line.mate, best: res.bestmove ?? null, pv: line.pv ?? [], depth: line.depth };
      }
      evals[i] = ev;
      done += 1;
      current = withAnalysis(current, history, [...evals]);
      await save(current);
      onProgress?.({ done, total, record: current });
    }
    return current;
  }

  return {
    run,
    stop() {
      stopped = true;
      if (searching) engine.cancel();
    },
  };
}
