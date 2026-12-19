import { newlyHanging, captureOf, uciToSan } from './tactics.js';

/**
 * 코치 설명: 템플릿 문장 하나. 우선순위대로 처음 맞는 것을 쓴다 (design.md 4장).
 * 기보 표기(Bxf7 등) 뒤에는 조사를 붙이지 않도록 문장을 짠다.
 */

// 이름, 주격 조사, 목적격 조사
const PIECE = {
  p: ['폰', '이', '을'],
  n: ['나이트', '가', '를'],
  b: ['비숍', '이', '을'],
  r: ['룩', '이', '을'],
  q: ['퀸', '이', '을'],
};

/** 수를 둔 쪽 입장의 메이트 수: 양수면 내가 메이트, 음수면 당하는 쪽, 메이트가 아니면 null */
function mateFor(ev, color) {
  if (ev?.mate == null) return null;
  return color === 'white' ? ev.mate : -ev.mate;
}

/**
 * @param {{
 *   grade: classify.js의 GRADES 중 하나,
 *   mover?: 'white'|'black', fenBefore?: string|null, fenAfter?: string, played?: string,
 *   before?: { cp, mate, best }, after?: { cp, mate },
 * }} p played·before.best는 UCI
 * @returns {string}
 */
export function explainMove({ grade, mover, fenBefore, fenAfter, played, before, after }) {
  if (grade === 'book') return '정석(이론)에 있는 수예요.';
  if (grade === 'brilliant') return '탁월한 수예요! 기물을 내주고 더 큰 것을 노려요.';
  if (grade === 'great') return '상대의 실수를 바로 응징한 수예요.';
  if (grade === 'best') return '최고의 수예요.';
  if (grade === 'excellent') return '훌륭한 수예요.';
  if (grade === 'good') return '좋은 수예요.';

  const bestSan = fenBefore && before?.best ? uciToSan(fenBefore, before.best) : null;
  if (grade === 'miss') return bestSan ? `상대의 실수를 살릴 기회를 놓쳤어요. 더 좋은 수: ${bestSan}` : '상대의 실수를 살릴 기회를 놓쳤어요.';
  if (!bestSan) return '더 좋은 수가 있었어요.';
  const better = `더 좋은 수: ${bestSan}`;

  if (mateFor(before, mover) > 0 && !(mateFor(after, mover) > 0)) return `메이트할 수 있었어요: ${bestSan}`;
  if (mateFor(after, mover) < 0) {
    // 이미 메이트를 당하는 중이었으면 '앞당겼다', 아니면 '피할 수 없게 됐다'
    if (mateFor(before, mover) < 0) return `메이트를 더 늦출 수 있었어요. ${better}`;
    return `이 수 다음에 상대가 메이트할 수 있어요. ${better}`;
  }

  const hanging = fenAfter && played ? newlyHanging({ fenBefore, fenAfter, mover, played })[0] : null;
  if (hanging) {
    const [name, subj] = PIECE[hanging.type];
    const how = hanging.reason === 'undefended' ? '공짜로 잡힐 수 있어요' : '더 약한 기물에게 잡힐 수 있어요';
    return `${name}${subj} ${how}. ${better}`;
  }

  const missed = captureOf(fenBefore, before.best);
  if (missed && missed !== 'k') {
    const [name, , obj] = PIECE[missed];
    return `${name}${obj} 잡을 수 있었어요: ${bestSan}`;
  }
  return better;
}
