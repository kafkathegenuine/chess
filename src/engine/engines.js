import { EngineClient } from './engine-client.js';

const ENGINE_URL = `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`;

let analysisEngine = null;
let playEngine = null;

/**
 * 대국용 엔진(전력). 봇은 여기서 후보 여러 개를 받아 사람처럼 실수를 섞어 고른다(bot/human-pick.js).
 * @returns {EngineClient}
 */
export function getPlayEngine() {
  if (!playEngine) {
    playEngine = new EngineClient(() => new Worker(ENGINE_URL));
    playEngine.init({ Hash: 16 }).catch(() => {});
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
