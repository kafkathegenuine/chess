import { classifyMove } from './classify.js';

/**
 * 복기 '다시 둬 보기': 내가 새로 둔 수를 판정한다.
 * - 'correct': 엔진 최선과 같거나 그만큼 좋은 수(최선·탁월·매우 좋음)
 * - 'good': 최선은 아니지만 괜찮은 수(아주 좋음·좋음). 성공으로 치고 최선을 함께 알려 준다
 * - 'same': 실제 게임에서 둔 그 수
 * - 'wrong': 그 밖(부정확·실수·대실수 등)
 * 평가가 없으면 null(아직 판단할 수 없다).
 * @param {{ before: object|null, after: object|null, mover: 'white'|'black', played: string, original: string }} p
 *   before: 원래 국면 평가(best 포함), after: 새 수 뒤 평가, played·original: UCI
 * @returns {{ verdict: 'correct'|'good'|'same'|'wrong', grade: string|null } | null}
 */
export function judgeRetry({ before, after, mover, played, original }) {
  if (played === original) return { verdict: 'same', grade: null };
  // 승급은 퀸으로 자동이라 최선이 다른 기물 승급이어도 칸이 같으면 맞힌 걸로 친다
  if (before?.best && played.slice(0, 4) === before.best.slice(0, 4)) return { verdict: 'correct', grade: 'best' };
  const grade = classifyMove({ before, after, mover, played });
  if (!grade) return null;
  if (['brilliant', 'great', 'best'].includes(grade)) return { verdict: 'correct', grade };
  if (['excellent', 'good'].includes(grade)) return { verdict: 'good', grade };
  return { verdict: 'wrong', grade };
}

/** 다시 둬 볼 만한 수: 내가 둔(혼자 둔 게임이면 아무 쪽) 부정확 이하의 수이고 엔진 최선을 안다 */
export const RETRY_GRADES = new Set(['inaccuracy', 'mistake', 'miss', 'blunder']);
