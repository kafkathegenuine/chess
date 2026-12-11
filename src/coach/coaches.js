/**
 * 레벨(봇 레이팅)마다 한 명씩 있는 코치. 초상화는 src/assets/avatars/coach-<레벨>.svg
 * (DiceBear avataaars로 안경·재킷·흰머리를 골라 만든 그림. 레벨이 높을수록 나이 든 선생님)
 * 코치 게임 기록은 botElo만 저장하므로, 이름은 이 표에서 찾는다(이름을 바꿔도 지난 기록이 따라온다).
 */
export const COACHES = [
  { elo: 400, name: 'Helen' },
  { elo: 800, name: 'Arthur' },
  { elo: 1200, name: 'Margaret' },
  { elo: 1600, name: 'Walter' },
  { elo: 2000, name: 'Edith' },
  { elo: 2400, name: 'Henry' },
];

/** @returns {{ elo: number, name: string } | null} */
export function coachFor(elo) {
  return COACHES.find((c) => c.elo === elo) ?? null;
}
