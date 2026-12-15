import { Chess } from 'chess.js';
import { BAD_GRADES } from '../analysis/classify.js';

/**
 * 코치의 말풍선 문장(엔진·DOM 없음). 수마다 코치가 한두 마디 한다.
 * - 내 수: 등급에 맞는 반응 + 그 수가 한 일(기물 꺼내기, 중앙 차지 등). 나쁜 수면 이유(explainMove)
 * - 코치 수: 코치가 자기 수의 생각을 1인칭으로 말한다(정답은 알려 주지 않는다)
 * 같은 말이 되풀이되지 않게 수 번호로 표현을 돌려 쓴다(다시 그려도 같은 문장이 나오게 무작위는 쓰지 않는다).
 */

// 이름, 목적격 조사
const PIECE = { p: ['폰', '을'], n: ['나이트', '를'], b: ['비숍', '을'], r: ['룩', '을'], q: ['퀸', '을'], k: ['킹', '을'] };
const pick = (list, n) => list[Math.abs(n) % list.length];

/**
 * 수 하나가 한 일을 한 가지로 고른다(먼저 맞는 것).
 * @param {{ from, to, san, promotion? }} played 기록의 수(game-session toMove) 또는 chess.js 수
 * @param {string} fenBefore 수를 두기 전 국면
 * @param {number} ply 수 번호(0부터)
 * @returns {{ kind: string, piece?: string, captured?: string }}
 */
export function moveIdea(played, fenBefore, ply) {
  // 기록의 수에는 기물·플래그가 없으니 국면에서 다시 둬서 얻는다
  let move;
  try {
    move = new Chess(fenBefore).move({ from: played.from, to: played.to, promotion: played.promotion });
  } catch {
    return { kind: 'other' };
  }
  const { piece, from, to, flags, san } = move;
  if (flags.includes('k') || flags.includes('q')) return { kind: 'castle' };
  if (move.promotion) return { kind: 'promote' };
  if (move.captured) return { kind: 'capture', piece, captured: move.captured };
  if (san.includes('+')) return { kind: 'check', piece };
  const backRank = move.color === 'w' ? '1' : '8';
  if ((piece === 'n' || piece === 'b') && from[1] === backRank) {
    if (piece === 'b' && ['b2', 'g2', 'b7', 'g7'].includes(to)) return { kind: 'fianchetto' };
    return { kind: 'develop', piece };
  }
  if (piece === 'p' && ['d4', 'e4', 'd5', 'e5', 'c4', 'c5'].includes(to) && ply < 20) return { kind: 'center' };
  if (piece === 'r' && openFile(fenBefore, to[0], from)) return { kind: 'open-file' };
  if (piece === 'q' && ply < 12) return { kind: 'early-queen' };
  if (piece === 'k' && ply < 40) return { kind: 'king' };
  return { kind: 'other', piece };
}

/** 그 줄에 폰이 하나도 없는지(룩이 옮겨 가기 전 국면 기준) */
function openFile(fen, file, from) {
  const board = new Chess(fen).board();
  const col = file.charCodeAt(0) - 97;
  if (from[0] === file) return false; // 같은 줄 안에서 움직였다
  return board.every((row) => row[col]?.type !== 'p');
}

/** 코치가 자기 수를 말할 때(1인칭) */
function coachSays(idea, ply) {
  const [name, obj] = PIECE[idea.piece] ?? ['기물', '을'];
  switch (idea.kind) {
    case 'castle':
      return '캐슬링으로 제 킹을 구석에 숨겼어요. 이제 룩도 싸울 수 있죠.';
    case 'promote':
      return '폰이 끝까지 가서 새 기물이 됐어요!';
    case 'capture': {
      const [cap, capObj] = PIECE[idea.captured];
      return pick([`${cap}${capObj} 잡았어요.`, `${cap}${capObj} 가져갈게요.`], ply);
    }
    case 'check':
      return pick(['체크! 킹을 먼저 지켜야 해요.', '체크예요. 어떻게 막을지 봐요.'], ply);
    case 'fianchetto':
      return '비숍을 긴 대각선에 세웠어요. 저 끝까지 노리고 있어요.';
    case 'develop':
      return pick([`${name}${obj} 꺼내서 싸움에 보탰어요.`, `${name}${obj} 앞으로 꺼냈어요. 기물은 빨리 나올수록 좋아요.`], ply);
    case 'center':
      return pick(['폰으로 중앙에 자리를 잡았어요.', '저도 중앙을 나눠 가질게요.'], ply);
    case 'open-file':
      return '룩을 열린 줄로 옮겼어요. 막힘없이 앞을 볼 수 있어요.';
    case 'early-queen':
      return '퀸을 조금 일찍 움직였어요. 쫓기지 않게 조심할게요.';
    case 'king':
      return '킹을 한 칸 옮겼어요.';
    default:
      return pick(['다음 계획을 위해 자리를 고쳤어요.', '조용히 준비하는 수예요.', '기물끼리 서로 받쳐 주게 했어요.'], ply);
  }
}

/** 내 좋은 수가 한 일(2인칭) */
function youDid(idea) {
  const [name, obj] = PIECE[idea.piece] ?? ['기물', '을'];
  switch (idea.kind) {
    case 'castle':
      return '캐슬링으로 킹을 안전하게 지켰네요.';
    case 'promote':
      return '폰을 끝까지 밀어 올렸네요!';
    case 'capture': {
      const [cap, capObj] = PIECE[idea.captured];
      return `${cap}${capObj} 잡았네요.`;
    }
    case 'check':
      return '체크로 몰아붙이네요.';
    case 'fianchetto':
      return '비숍을 긴 대각선에 세웠네요.';
    case 'develop':
      return `${name}${obj} 꺼냈네요. 기물을 빨리 꺼낼수록 좋아요.`;
    case 'center':
      return '중앙에 폰을 세웠네요. 중앙을 쥐면 기물이 다니기 편해져요.';
    case 'open-file':
      return '룩을 열린 줄에 올렸네요.';
    case 'early-queen':
      return '퀸을 일찍 꺼냈네요. 상대 기물에 쫓기지 않게 조심해요.';
    default:
      return '';
  }
}

const PRAISE = {
  brilliant: ['와, 탁월한 수예요!', '이건 정말 멋진 수예요!'],
  great: ['좋아요, 상대의 실수를 바로 잡아냈어요!', '정확하게 응징했어요!'],
  best: ['완벽해요!', '최고의 수예요.', '저라도 이렇게 뒀을 거예요.'],
  excellent: ['훌륭해요.', '아주 좋아요.'],
  good: ['좋아요.', '괜찮은 수예요.'],
  book: ['정석대로 잘 두고 있어요.', '이론에 있는 수예요.'],
};
const OOPS = {
  inaccuracy: ['음, 조금 아쉬워요.', '나쁘진 않지만 더 좋은 수가 있었어요.'],
  mistake: ['앗, 이건 실수예요.', '이런, 흐름을 조금 내줬어요.'],
  miss: ['아까워요! 기회가 있었어요.'],
  blunder: ['이런! 큰 실수예요.', '앗, 이건 크게 손해예요.'],
};

/**
 * 내 수에 대한 말.
 * @param {{ grade, text, san }} fb coach-review.js feedbackFor 결과(text는 explainMove)
 * @param {{ kind }} idea moveIdea 결과
 * @param {number} ply
 * @param {string|null} opening 정석이면 오프닝 이름
 */
export function aboutMyMove(fb, idea, ply, opening = null) {
  if (!fb.grade) return '';
  if (OOPS[fb.grade]) {
    const lead = pick(OOPS[fb.grade], ply);
    const why = fb.text && !fb.text.startsWith('더 좋은 수가 있었어요') ? ` ${fb.text}` : '';
    return `${lead}${why}`;
  }
  const lead = pick(PRAISE[fb.grade] ?? PRAISE.good, ply);
  if (fb.grade === 'book' && opening) return `${lead} 지금 수순은 ‘${opening}’ 오프닝이에요.`;
  const did = youDid(idea);
  return did ? `${lead} ${did}` : lead;
}

/** 코치 자기 수에 대한 말. 코치가 실수했으면 기회를 알려 준다(답은 힌트로) */
export function aboutCoachMove(grade, idea, ply) {
  if (grade === 'blunder') return '앗, 제가 큰 실수를 했어요. 놓치지 마세요!';
  if (grade === 'mistake' || grade === 'miss') return '음, 제 수가 좋지 않았어요. 기회를 찾아보세요.';
  return coachSays(idea, ply);
}

/** 나쁜 수 뒤 코치가 멈춰서 물을지 */
export const shouldPause = (grade) => BAD_GRADES.has(grade);

export function greeting(name) {
  return `안녕하세요! 코치 ${name}입니다. 편하게 둬 봐요. 막히면 전구를 눌러 힌트를 받아요.`;
}

/** @param {'win'|'loss'|'draw'} outcome 내 입장 */
export function farewell(outcome) {
  if (outcome === 'win') return '축하해요, 이겼어요! 복기하면서 잘한 수를 다시 봐요.';
  if (outcome === 'loss') return '수고했어요. 복기로 어디서 흐름이 바뀌었는지 같이 봐요.';
  return '무승부예요. 팽팽한 대국이었어요.';
}
