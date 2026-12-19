import { botFor } from './bots.js';

/**
 * 봇 대국에서 봇이 하는 말. 말투는 봇 캐릭터(bots.js)마다 다르다.
 * 수를 평가하지 않는다(좋다·나쁘다는 게임이 끝난 뒤 리뷰에서 코치가).
 * 잡기·체크·캐슬링 같은 눈에 보이는 일에만 반응하고, 나머지는 가벼운 말.
 * 같은 국면에서는 늘 같은 말을 고른다(다시 그려도 말이 바뀌지 않게).
 */

const PIECE = { p: '폰', n: '나이트', b: '비숍', r: '룩', q: '퀸' };

const pick = (list, n) => list[((n % list.length) + list.length) % list.length];

/**
 * 대국 중 봇의 한마디.
 * @param {{ history: Array<{ color, san, captured? }>, botColor: 'white'|'black', elo?: number }} p
 */
export function botLine({ history, botColor, elo }) {
  const bot = botFor(elo);
  const n = history.length;
  if (!n) return pick(botColor === 'white' ? bot.greetFirst : bot.greet, 0);
  const m = history[n - 1];
  const check = m.san.includes('+');
  if (m.color !== botColor) {
    if (check) return pick(bot.theirCheck, n);
    if (m.captured) return pick(bot.theirCapture(PIECE[m.captured]), n);
    return pick(bot.theirQuiet, n);
  }
  if (check) return pick(bot.botCheck, n);
  if (m.captured) return pick(bot.botCapture(PIECE[m.captured]), n);
  if (m.san.startsWith('O-O')) return bot.castle;
  return pick(bot.botQuiet, n);
}

/**
 * 게임이 끝났을 때(패널·결과 창). outcome은 사람 입장.
 * @param {'win'|'loss'|'draw'} outcome
 * @param {{ analyzing?: boolean, elo?: number }} [opts] analyzing: 결과 창에서 분석을 기다리는 중
 */
export function botEndLine(outcome, { analyzing = false, elo } = {}) {
  const bot = botFor(elo);
  return (analyzing ? bot.review : bot.end)[outcome];
}
