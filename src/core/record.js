import { Chess } from 'chess.js';
import { GameSession } from './game-session.js';
import { cleanTime } from './time-control.js';

/**
 * 게임 기록(design.md 5장) ↔ GameSession 변환.
 * 수 순서의 원본은 record.pgn 이다.
 */
export const SCHEMA_VERSION = 1;

export function emptyAnalysis() {
  return { state: 'none', depth: null, engine: null, accuracy: null };
}

/** 직전 기록과 수 순서가 같은 앞부분의 길이(수 개수). prev에 PGN이 없으면 같은 수로 본다 */
function commonPlies(prev, history) {
  if (!prev?.pgn) return history.length;
  let prevMoves;
  try {
    prevMoves = movesFromPgn(prev.pgn);
  } catch {
    return 0;
  }
  let k = 0;
  while (k < prevMoves.length && k < history.length && prevMoves[k].san === history[k].san) k++;
  return k;
}

/** 앞쪽 keep개만 남기고 길이를 len으로 맞춘다 */
function keepPrefix(arr, keep, len) {
  return Array.from({ length: len }, (_, i) => (i < keep ? (arr?.[i] ?? null) : null));
}

/**
 * @param {GameSession} session
 * @param {object} [prev] 직전 기록. 수 순서가 같은 앞부분의 평가·등급과 분석·코치 정보를 이어받는다.
 *   무른 뒤 다른 수를 두면 그 수부터의 평가·등급은 버린다.
 */
export function recordFromSession(session, prev) {
  const history = session.history;
  const plies = history.length;
  const same = commonPlies(prev, history);
  return {
    id: session.id,
    schemaVersion: SCHEMA_VERSION,
    createdAt: session.createdAt,
    updatedAt: new Date().toISOString(),
    mode: session.mode,
    botElo: session.botElo,
    opponent: session.opponent ?? null,
    myColor: session.myColor,
    status: session.status,
    result: session.result,
    termination: session.termination,
    startFen: session.startFen,
    ...(session.clock ? { time: session.time, clock: session.clock.toJSON() } : {}), // 시간 설정('3+2')과 남은 시간
    pgn: session.pgn(),
    evals: keepPrefix(prev?.evals, same + 1, plies + 1), // 국면 0..same은 같다
    grades: keepPrefix(prev?.grades, same, plies),
    analysis: prev?.analysis ?? emptyAnalysis(),
    coach: prev?.coach ?? { retries: 0 },
    ...(prev?.chat ? { chat: prev.chat } : {}), // 온라인 대국 채팅
    ...(prev?.takebacks ? { takebacks: prev.takebacks } : {}), // 온라인 대국에서 무르기를 한 횟수(동기화용)
    ...(prev?.hints ? { hints: prev.hints } : {}), // 봇전에서 힌트를 누른 횟수(스타 계산, stars.js)
  };
}

/** 기록의 PGN에서 수 목록(verbose)을 읽는다 */
export function movesFromPgn(pgn) {
  const c = new Chess();
  c.loadPgn(pgn);
  return c.history({ verbose: true });
}

/** @returns {GameSession} */
export function sessionFromRecord(record) {
  const s = new GameSession({
    id: record.id,
    mode: record.mode,
    myColor: record.myColor,
    botElo: record.botElo,
    opponent: record.opponent ?? null,
    startFen: record.startFen,
    createdAt: record.createdAt,
  });
  for (const m of movesFromPgn(record.pgn)) {
    if (!s.move(m.from, m.to, m.promotion)) throw new Error(`기록의 수를 둘 수 없어요: ${m.san}`);
  }
  // 수를 다 되살린 뒤에 시계를 단다. 온라인은 자리를 비운 동안에도 흐르고, 봇·로컬은 멈춘 채 화면이 열리길 기다린다(runClock)
  const time = cleanTime(record.time);
  if (time) s.setClock(time, record.clock, record.mode === 'online' && record.status === 'ongoing');
  if (record.status === 'finished' && s.status === 'ongoing') {
    s.endExternally({ termination: record.termination, result: record.result });
  }
  return s;
}
