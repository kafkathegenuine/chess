import { EngineClient } from './engine-client.js';

const ENGINE_URL = `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`;

let analysisEngine = null;
let playEngine = null;

/**
 * 대국용 엔진(실력 제한). 봇의 수를 고른다. UCI_Elo는 게임마다 setOptions로 바꾼다.
 * @returns {EngineClient}
 */
export function getPlayEngine() {
  if (!playEngine) {
    playEngine = new EngineClient(() => new Worker(ENGINE_URL));
    playEngine.init({ Hash: 16, UCI_LimitStrength: true }).catch(() => {});
  }
  return playEngine;
}

/**
 * 분석용 엔진(전력). 처음 부를 때 띄우고 앱이 끝날 때까지 재사용한다.
 * @returns {EngineClient}
 */
export function getAnalysisEngine() {
  if (!analysisEngine) {
    analysisEngine = new EngineClient(() => new Worker(ENGINE_URL));
    analysisEngine.init({ Hash: 32, MultiPV: 1 }).catch(() => {
      // 오류는 analyze() 쪽에서도 전달된다
    });
  }
  return analysisEngine;
}
