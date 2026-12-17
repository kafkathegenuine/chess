/**
 * 홈 배경. 모양은 app.css의 .home[data-bg='…']가 정하고, 여기는 목록·이름·기본값만 둔다.
 * swatch: 고르기 팝업의 작은 미리보기(같은 배경을 줄인 것).
 */
export const HOME_BACKGROUNDS = [
  { id: 'fog', name: '안개 블루', swatch: 'radial-gradient(60% 50% at 50% 35%, #fff 0, transparent 70%), linear-gradient(180deg, #cfe0f2, #e9eef4 60%, #d6dde6)' },
  { id: 'pastel', name: '파스텔 메시', swatch: 'radial-gradient(60% 60% at 20% 25%, #d9ccff 0, transparent 70%), radial-gradient(60% 60% at 85% 20%, #ffd6c2 0, transparent 70%), radial-gradient(70% 70% at 70% 90%, #c6f1e0 0, transparent 70%), radial-gradient(60% 60% at 15% 90%, #ffe9a8 0, transparent 70%), #f6f4f1' },
];

export const DEFAULT_HOME_BG = 'fog';

/** 저장된 id → 배경. 모르는 값이면 기본 배경 */
export function homeBackground(id) {
  return HOME_BACKGROUNDS.find((b) => b.id === id) ?? HOME_BACKGROUNDS.find((b) => b.id === DEFAULT_HOME_BG);
}
