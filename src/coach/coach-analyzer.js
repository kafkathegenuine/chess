import { terminalEval } from '../analysis/analysis-record.js';

/**
 * 코치용 국면 평가기. 분석용 엔진으로 국면을 하나씩 평가해 FEN별로 기억한다.
 * - want(fens): 평가가 필요한 국면 목록(앞쪽이 먼저). 이미 아는 국면은 건너뛴다.
 * - 진행 중인 탐색은 목록이 바뀌어도 끝까지 둔다(결과는 캐시에 남아 쓸모가 있다).
 * - 끝난 국면(메이트·스테일메이트·기물 부족)은 엔진 없이 점수를 매긴다.
 *
 * 평가값(백 기준): { cp, mate, best, pv, depth }  best는 UCI, 끝난 국면은 best: null
 */
export function createCoachAnalyzer({ engine, depth = 16, onUpdate, onError }) {
  const cache = new Map();
  let wanted = [];
  let running = null; // 탐색 중인 FEN
  let stopped = false;
  let failed = false;

  function pump() {
    if (stopped || failed || running) return;
    for (const fen of wanted) {
      if (cache.has(fen)) continue;
      const known = terminalEval(fen);
      if (known) {
        cache.set(fen, known);
        onUpdate(fen);
        continue;
      }
      search(fen);
      return;
    }
  }

  function search(fen) {
    running = fen;
    engine
      .analyze({ fen, depth })
      .then((res) => {
        running = null;
        if (stopped) return;
        const line = res?.lines?.[0];
        if (line) {
          cache.set(fen, { cp: line.cp, mate: line.mate, best: res.bestmove ?? null, pv: line.pv ?? [], depth: line.depth });
          onUpdate(fen);
        }
        pump(); // 취소돼 결과가 없으면 같은 국면을 다시 시도한다
      })
      .catch((err) => {
        running = null;
        if (stopped) return;
        failed = true;
        onError?.(err.message);
      });
  }

  return {
    /** @param {string[]} fens 평가가 필요한 국면, 급한 것부터 */
    want(fens) {
      wanted = fens;
      pump();
    },
    /** @returns {{ cp, mate, best, pv, depth }|null} */
    get(fen) {
      return cache.get(fen) ?? null;
    },
    /** 기록에 저장돼 있던 평가를 캐시에 넣는다 */
    seed(fen, ev) {
      if (ev && !cache.has(fen)) cache.set(fen, ev);
    },
    stop() {
      stopped = true;
      if (running) engine.cancel();
    },
  };
}
