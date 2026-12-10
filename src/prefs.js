/**
 * 브라우저에 저장하는 사용자 설정 (게임 기록과 무관한 것).
 */
const DEFAULTS = {
  autoFlip: false,
  showEvalBar: true, // 로컬·복기
  showEvalBarBot: false, // 봇 대전 중에는 힌트가 되므로 기본으로 끔
  showBestArrow: true, // 복기: 분석된 국면의 최선의 수 화살표
  showEvalBarCoach: true, // 코치 모드는 배우는 자리라 기본으로 켬
  botElo: 800,
  botColor: 'white', // 'white' | 'black' | 'random'
  boardTheme: 'green', // ui/board-themes.js
  showCoords: true,
  moveSound: true,
  autoQueen: false, // 폰 승격 때 묻지 않고 퀸
  sidebarCollapsed: false, // 넓은 화면에서 사이드바를 접어 둠
};

/** @param {keyof typeof DEFAULTS} name */
export function getPref(name) {
  const raw = localStorage.getItem(`chess.${name}`);
  if (raw === null) return DEFAULTS[name];
  try {
    return JSON.parse(raw);
  } catch {
    return DEFAULTS[name];
  }
}

/** @param {keyof typeof DEFAULTS} name */
export function setPref(name, value) {
  localStorage.setItem(`chess.${name}`, JSON.stringify(value));
}
