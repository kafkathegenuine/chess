/**
 * 레벨(봇 레이팅)마다 한 명씩 있는 코치. 초상화는 이름 첫 글자 모노그램.
 * 코치 게임 기록은 botElo만 저장하므로, 이름·색은 이 표에서 찾는다(이름을 바꿔도 지난 기록이 따라온다).
 */
export const COACHES = [
  { elo: 400, name: '다온', color: '#d8b98a' },
  { elo: 800, name: '하람', color: '#9cc3a8' },
  { elo: 1200, name: '서윤', color: '#a9b4dc' },
  { elo: 1600, name: '지호', color: '#dca08e' },
  { elo: 2000, name: '리안', color: '#c4a6d6' },
  { elo: 2400, name: '무진', color: '#e3cf7e' },
];

/** @returns {{ elo: number, name: string, color: string } | null} */
export function coachFor(elo) {
  return COACHES.find((c) => c.elo === elo) ?? null;
}
