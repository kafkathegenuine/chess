/**
 * 코치는 프리렌 한 명. 레벨(봇 레이팅)마다 실력만 다르다. 초상화는 src/assets/avatars/coach.png
 * 코치 게임 기록은 botElo만 저장하므로, 이름은 이 표에서 찾는다(이름을 바꿔도 지난 기록이 따라온다).
 */
const NAME = '프리렌';
export const COACHES = [400, 800, 1200, 1600, 2000, 2400].map((elo) => ({ elo, name: NAME }));

/** @returns {{ elo: number, name: string } | null} */
export function coachFor(elo) {
  return COACHES.find((c) => c.elo === elo) ?? null;
}
