import { coachFor } from '../coach/coaches.js';

export const COLOR_LABEL = { white: '백', black: '흑' };

export const MODE_LABEL = { local: '로컬', bot: '봇', coach: '코치', online: '온라인', imported: '가져온 게임' };

export const TERMINATION_LABEL = {
  checkmate: '체크메이트',
  stalemate: '스테일메이트',
  threefold: '3회 반복',
  'fifty-move': '50수 규칙',
  insufficient: '기물 부족',
  resign: '기권',
  'draw-agreed': '합의 무승부',
  abandoned: '중단',
  left: '연결 끊김', // 온라인: 상대가 돌아오지 않아 남은 쪽이 승리로 끝냄
};

export function resultLabel(result) {
  if (result === '1-0') return '백 승';
  if (result === '0-1') return '흑 승';
  if (result === '1/2-1/2') return '무승부';
  return '진행 중';
}

/**
 * 기록·세션의 결과 제목: "백 승", "무승부", "중단", "진행 중", "결과 없음"
 * @param {{ status: string, result: string, termination: string|null }} g
 */
export function resultTitle(g) {
  if (g.status === 'ongoing') return '진행 중';
  if (g.termination === 'abandoned') return '중단';
  if (g.result === '*') return '결과 없음';
  return resultLabel(g.result);
}

/** 내 색이 있는 게임에서 내 입장의 결과: "승리" | "패배" | "무승부" | null */
export function myOutcome(g) {
  if (!g.myColor || g.status !== 'finished') return null;
  if (g.result === '1/2-1/2') return '무승부';
  if (g.result === '1-0') return g.myColor === 'white' ? '승리' : '패배';
  if (g.result === '0-1') return g.myColor === 'black' ? '승리' : '패배';
  return null;
}

/** 상대 이름: 봇은 "봇", 코치는 코치 이름, 온라인은 상대 닉네임 */
export function opponentName(g) {
  if (g.mode === 'online') return g.opponent?.nickname || '상대';
  if (g.mode === 'coach') return coachFor(g.botElo)?.name ?? '코치';
  return '봇';
}

/** 선수 줄용: 이름과 보조 표시(봇·코치 레이팅) */
export function playerParts(g, color, nickname = '나') {
  if (!g.myColor || g.mode === 'local' || g.mode === 'imported') return { name: COLOR_LABEL[color], sub: '' };
  if (color === g.myColor) return { name: nickname, sub: '' };
  return { name: opponentName(g), sub: g.botElo ? String(g.botElo) : '' };
}

/** 사이드바 기록 줄의 상대: "봇 800", "Helen", 온라인 상대 닉네임, "로컬 대국" */
export function matchLabel(g) {
  if (g.mode === 'local') return '로컬 대국';
  if (g.mode === 'imported' || !g.myColor) return '가져온 게임';
  return g.mode === 'bot' && g.botElo ? `봇 ${g.botElo}` : opponentName(g);
}

/**
 * 사이드바 기록 줄의 짧은 결과와 색 구분
 * @returns {{ text: string, tone: 'win'|'loss'|'draw'|'muted'|'live' }}
 */
export function shortOutcome(g) {
  if (g.status === 'ongoing') return { text: '두는 중', tone: 'live' };
  if (g.termination === 'abandoned' || g.result === '*') return { text: '중단', tone: 'muted' };
  const mine = myOutcome(g);
  if (mine === '승리') return { text: '승', tone: 'win' };
  if (mine === '패배') return { text: '패', tone: 'loss' };
  if (g.result === '1/2-1/2') return { text: '무', tone: 'draw' };
  return { text: g.result === '1-0' ? '백 승' : '흑 승', tone: 'draw' };
}

/** 반수(ply) 개수 → 기보 번호 기준 수 (e4 e5 = 1수) */
export function moveCountLabel(plies) {
  return `${Math.ceil(plies / 2)}수`;
}

/** "2026.12.09 14:05" (현지 시각) */
export function formatDateTime(iso) {
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
