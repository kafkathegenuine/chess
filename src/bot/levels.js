/**
 * 봇 레이팅 단계 → 엔진 설정. 난이도 조정은 이 표만 고친다.
 * Stockfish의 UCI_Elo 최소값이 1320이라 그 아래 단계는 랜덤 수를 섞는다.
 *   uciElo: UCI_Elo 값, randomRate: 합법 수 중 아무거나 둘 확률, movetime: 생각 시간(ms)
 */
export const BOT_LEVELS = [
  { elo: 400, uciElo: 1320, randomRate: 0.45, movetime: 300 },
  { elo: 800, uciElo: 1320, randomRate: 0.25, movetime: 400 },
  { elo: 1200, uciElo: 1320, randomRate: 0.1, movetime: 500 },
  { elo: 1600, uciElo: 1600, randomRate: 0, movetime: 800 },
  { elo: 2000, uciElo: 2000, randomRate: 0, movetime: 1000 },
  { elo: 2400, uciElo: 2400, randomRate: 0, movetime: 1200 },
];

export function getLevel(elo) {
  const level = BOT_LEVELS.find((l) => l.elo === elo);
  if (!level) throw new Error(`없는 봇 레이팅: ${elo}`);
  return { ...level };
}

/**
 * 무승부 제안을 받을지: 봇 입장 평가가 0 이하(동등하거나 불리)면 받는다.
 * @param {{ cp: number|null, mate: number|null }} ev 백 기준 평가
 * @param {'white'|'black'} botColor
 */
export function botAcceptsDraw(ev, botColor) {
  const sign = botColor === 'white' ? 1 : -1;
  if (ev.mate != null) return ev.mate * sign < 0;
  return ev.cp * sign <= 0;
}
