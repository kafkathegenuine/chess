/**
 * 봇의 다음 수 고르기.
 * - level.randomRate 확률로 합법 수 중 아무거나
 * - 아니면 대국용 엔진(실력 제한)에 level.movetime 동안 묻는다
 * - 너무 빨리 두지 않도록 최소 지연을 둔다 (함수면 수마다 새로 뽑는다)
 * - 엔진이 실패하면 랜덤 수로 대신하고 onEngineError로 알린다
 */

/** "e7e8q" → { from: 'e7', to: 'e8', promotion: 'q' } */
export function parseUciMove(uci) {
  const out = { from: uci.slice(0, 2), to: uci.slice(2, 4) };
  if (uci.length > 4) out.promotion = uci[4];
  return out;
}

/**
 * @param {{
 *   engine: { analyze: Function, cancel: Function },
 *   level: { randomRate: number, movetime: number },
 *   random?: () => number,
 *   minDelayMs?: number | (() => number),
 *   onEngineError?: (message: string) => void,
 * }} opts
 */
export function createBotPlayer({ engine, level, random = Math.random, minDelayMs = 400, onEngineError }) {
  let token = 0;
  let wake = null; // 지연 중 취소되면 바로 깨운다

  const pick = (moves) => moves[Math.min(moves.length - 1, Math.floor(random() * moves.length))];

  function delay(ms) {
    if (ms <= 0) return Promise.resolve();
    return new Promise((resolve) => {
      const t = setTimeout(resolve, ms);
      wake = () => {
        clearTimeout(t);
        resolve();
      };
    });
  }

  return {
    /**
     * @param {string} fen
     * @param {Array<{ from, to, promotion? }>} legalMoves
     * @returns {Promise<{ from, to, promotion?, source: 'engine'|'random' } | null>} 취소되면 null
     */
    async chooseMove(fen, legalMoves) {
      const my = ++token;
      const started = Date.now();
      const wait = typeof minDelayMs === 'function' ? minDelayMs() : minDelayMs;
      let move = null;

      if (random() < level.randomRate) {
        move = { ...pick(legalMoves), source: 'random' };
      } else {
        try {
          const res = await engine.analyze({ fen, movetime: level.movetime });
          if (my !== token) return null;
          if (res === null) return null; // 취소됨
          if (res.bestmove) move = { ...parseUciMove(res.bestmove), source: 'engine' };
        } catch (err) {
          if (my !== token) return null;
          onEngineError?.(err.message);
        }
        if (!move) move = { ...pick(legalMoves), source: 'random' };
      }

      await delay(wait - (Date.now() - started));
      return my === token ? move : null;
    },

    cancel() {
      token++;
      engine.cancel();
      wake?.();
      wake = null;
    },
  };
}
