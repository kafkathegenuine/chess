/**
 * 현재 국면을 계속 평가해 평가 막대에 알려준다.
 * 국면이 바뀌면 이전 탐색을 취소하고 새로 시작한다.
 *
 * onUpdate로 보내는 값:
 *   { cp, mate, depth }  탐색 중 갱신 (백 기준)
 *   { result }           끝난 게임 ('1-0' | '0-1' | '1/2-1/2')
 *   { error }            엔진 오류
 *
 * @param {{ analyze: Function, cancel: Function }} engine EngineClient
 */
export function createLiveEval(engine, { depth = 18, onUpdate }) {
  let currentFen = null;
  let token = 0;
  let stopped = false;

  return {
    /** @param {{ fen: string, status: string, result: string }} state */
    update(state) {
      if (stopped) return;
      if (state.status === 'finished') {
        if (currentFen !== null) engine.cancel();
        currentFen = null;
        token++;
        onUpdate({ result: state.result });
        return;
      }
      if (state.fen === currentFen) return;
      currentFen = state.fen;
      const my = ++token;
      engine.cancel();
      engine
        .analyze({
          fen: state.fen,
          depth,
          onInfo: (line) => {
            if (stopped || my !== token || line.multipv !== 1) return;
            onUpdate({ cp: line.cp, mate: line.mate, depth: line.depth });
          },
        })
        .catch((err) => {
          if (!stopped && my === token) onUpdate({ error: err.message });
        });
    },
    stop() {
      stopped = true;
      token++;
      engine.cancel();
    },
  };
}
