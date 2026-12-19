/**
 * 봇 대국에서 봇이 하는 말. 수를 평가하지 않는다(좋다·나쁘다는 게임이 끝난 뒤 리뷰에서 코치가).
 * 잡기·체크·캐슬링 같은 눈에 보이는 일에만 반응하고, 나머지는 가벼운 말.
 * 같은 국면에서는 늘 같은 말을 고른다(다시 그려도 말이 바뀌지 않게).
 */

const PIECE = { p: '폰', n: '나이트', b: '비숍', r: '룩', q: '퀸' };

const pick = (list, n) => list[((n % list.length) + list.length) % list.length];

const GREET = ['잘 부탁해! 편하게 둬.', '한 판 해 볼까? 네 차례야.', '준비됐어. 어디 한번 해 봐.'];
const GREET_BOT_FIRST = ['내가 먼저 둘게. 잘 부탁해!', '먼저 간다! 따라와 봐.'];
const MY_QUIET = ['음… 그렇게 나온다 이거지.', '어디 보자…', '좋아, 나도 생각해 볼게.', '흠, 그 수는 처음 보는데.'];
const BOT_QUIET = ['네 차례야.', '자, 이제 어떻게 할래?', '이 정도면 괜찮겠지?', '천천히 생각해도 돼.'];

/**
 * 대국 중 봇의 한마디.
 * @param {{ history: Array<{ color, san, captured? }>, botColor: 'white'|'black' }} p
 */
export function botLine({ history, botColor }) {
  const n = history.length;
  if (!n) return botColor === 'white' ? pick(GREET_BOT_FIRST, 0) : pick(GREET, 0);
  const m = history[n - 1];
  const check = m.san.includes('+');
  if (m.color !== botColor) {
    if (check) return pick(['앗, 체크!', '체크라고? 잠깐만.'], n);
    if (m.captured) return pick([`으, 내 ${PIECE[m.captured]}!`, `${PIECE[m.captured]}를 가져가다니…`], n);
    return pick(MY_QUIET, n);
  }
  if (check) return pick(['체크야!', '체크! 어떻게 막을래?'], n);
  if (m.captured) return pick([`${PIECE[m.captured]} 잘 먹을게!`, `${PIECE[m.captured]}는 내가 가져간다.`], n);
  if (m.san.startsWith('O-O')) return '킹은 안전한 데로 옮겨 둘게.';
  return pick(BOT_QUIET, n);
}

/**
 * 게임이 끝났을 때(패널·결과 창). outcome은 사람 입장.
 * @param {'win'|'loss'|'draw'} outcome
 * @param {{ analyzing?: boolean }} [opts] analyzing: 결과 창에서 분석을 기다리는 중
 */
export function botEndLine(outcome, { analyzing = false } = {}) {
  if (analyzing) {
    if (outcome === 'win') return '으… 졌다. 어디서 꼬였는지 보는 중';
    if (outcome === 'loss') return '이겼다! 어떻게 이겼는지 돌아보는 중';
    return '비겼네. 어땠는지 돌아보는 중';
  }
  if (outcome === 'win') return '졌다… 잘 뒀어! 한 판 더 할래?';
  if (outcome === 'loss') return '내가 이겼어! 다음 판엔 더 세게 와 봐.';
  return '비겼네. 팽팽했어!';
}
