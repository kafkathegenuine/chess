/**
 * 봇 레이팅 단계 → 수 고르는 방식. 난이도 조정은 이 표만 고친다.
 * 엔진(전력)에 후보 multipv개를 depth까지 묻고, human-pick.js가 사람처럼 실수를 섞어 고른다.
 *   temperature: 보통 수의 부정확함(높을수록 작은 손해를 자주), blunderRate: 큰 실수(200cp 이상)를 두는 확률
 * 맞춘 방법(2026-12):
 *  1) 사람 블리츠 통계(chess.com 3분 3억 수 분석: 승부가 안 난 국면에서 100cp 이상 잃는 수가 1200 14.7%, 2000 9.3%,
 *     800대 평균 손실 86 / 2800대 29)에 맞춰 처음 값을 잡고,
 *  2) 이웃 레벨끼리 실제로 두게 해(각 20판 안팎) 낮은 쪽 점수가 400점 차이에 맞는 10% 안팎이 되게 벌렸다.
 *     마지막 결과: 400:800 4/24, 800:1200 1.5/24, 1200:1600 4/20, 1600:2000 3.5/20, 2000:2400 2.5/20.
 */
const SEARCH = { depth: 10, multipv: 20 };
export const BOT_LEVELS = [
  { elo: 400, temperature: 90, blunderRate: 0.5, ...SEARCH },
  { elo: 800, temperature: 65, blunderRate: 0.34, ...SEARCH },
  { elo: 1200, temperature: 45, blunderRate: 0.2, ...SEARCH },
  { elo: 1600, temperature: 38, blunderRate: 0.12, ...SEARCH },
  { elo: 2000, temperature: 30, blunderRate: 0.06, ...SEARCH },
  { elo: 2400, temperature: 22, blunderRate: 0.025, ...SEARCH },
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
