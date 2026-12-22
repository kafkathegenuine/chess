/**
 * 시간 설정. '3+2' 같은 글자 하나로 저장하고 주고받는다: 각자 3분, 한 수 둘 때마다 2초 추가. null이면 제한 없음.
 */
export const TIME_GROUPS = [
  { title: '불릿', times: ['1+0', '1+1', '2+1'] },
  { title: '블리츠', times: ['3+0', '3+2', '5+0', '5+5'] },
  { title: '래피드', times: ['10+0', '15+10', '20+0', '30+0'] },
];
export const TIME_PRESETS = TIME_GROUPS.flatMap((g) => g.times);
export const MAX_MINUTES = 180;
export const MAX_INCREMENT = 60;

/** '3+2' → { minutes: 3, increment: 2 }. 모르는 모양이거나 범위 밖이면 null(제한 없음) */
export function parseTime(time) {
  const m = /^(\d{1,3})\+(\d{1,2})$/.exec(typeof time === 'string' ? time : '');
  if (!m) return null;
  const minutes = Number(m[1]);
  const increment = Number(m[2]);
  if (minutes < 1 || minutes > MAX_MINUTES || increment > MAX_INCREMENT) return null;
  return { minutes, increment };
}

/** 저장된 값·남이 보낸 값 정리: 쓸 수 있는 시간이면 그대로, 아니면 null */
export function cleanTime(time) {
  const t = parseTime(time);
  return t ? `${t.minutes}+${t.increment}` : null;
}

/** "3분 | 2초", "10분", "제한 없음" */
export function timeLabel(time) {
  const t = parseTime(time);
  if (!t) return '제한 없음';
  return t.increment ? `${t.minutes}분 | ${t.increment}초` : `${t.minutes}분`;
}

export const LOW_TIME_MS = 20_000;

/** 남은 시간 글자: "1:05:00", "3:00", 20초 아래는 "0:09.4" */
export function formatClock(ms) {
  const p = (n) => String(n).padStart(2, '0');
  if (ms < LOW_TIME_MS) {
    const tenths = Math.max(0, Math.ceil(ms / 100));
    return `0:${p(Math.floor(tenths / 10))}.${tenths % 10}`;
  }
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${p(m)}:${p(s % 60)}` : `${m}:${p(s % 60)}`;
}
