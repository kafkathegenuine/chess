/**
 * 봇·로컬 대국을 떠날 때의 남은 시간. 기록은 수를 둘 때만 저장되고, 창을 닫을 때는 IndexedDB 저장이 끝나지 않을 수 있어서
 * 바로 써지는 localStorage에 마지막 시계만 남긴다(없으면 새로고침으로 쓴 시간을 되돌릴 수 있다).
 */
const KEY = 'chess.clockStash';

export function stashClock(session) {
  localStorage.setItem(KEY, JSON.stringify({ id: session.id, plies: session.history.length, clock: session.clock.toJSON() }));
}

/** @returns 이 기록에 맞는 시계를 넣은 기록(맞는 것이 없으면 그대로) */
export function withStashedClock(record) {
  if (!record.clock || record.status !== 'ongoing') return record;
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (s?.id === record.id && s.plies === record.evals.length - 1 && s.clock.at >= record.clock.at) return { ...record, clock: s.clock };
  } catch {
    // 망가진 값은 무시한다
  }
  return record;
}
