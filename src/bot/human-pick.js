/**
 * 사람 같은 수 고르기. 엔진 후보 여러 개(MultiPV)를 받아, 레벨에 맞게 '그럴듯한 실수'를 섞어 하나를 고른다.
 *
 * 사람의 실수는 두 갈래다:
 *  - 보통 수: 대개 좋은 수를 두지만 조금씩 손해 보는 수도 둔다 → 후보마다 손실(최선 대비 cp)에 따라
 *    exp(-손실 / temperature) 비율로 뽑는다(온도가 높을수록 덜 정확).
 *  - 큰 실수: 가끔(blunderRate) 수를 놓치고 기물을 내주는 수를 둔다 → 손실 200cp 이상 후보 중에서,
 *    손실이 작을수록 조금 더 자주 뽑는다. 그런 후보가 없으면 보통 수로.
 * 레벨별 수치는 사람 블리츠(3분) 통계의 '승부가 안 난 국면에서 100cp 이상 잃는 수' 비율에 맞췄다(levels.js).
 */

const LOSS_CAP = 1000; // 한 수의 손실은 이만큼까지만 센다(메이트 등)
const BIG_LOSS = 200; // 큰 실수로 보는 손실
const BIG_SPREAD = 400; // 큰 실수 후보끼리 뽑는 비율의 완만함

/** 후보 점수(백 기준 cp/mate) → 둘 차례 기준 하나의 수치. 메이트는 가까울수록 크다 */
function scoreFor({ cp, mate }, turn) {
  const sign = turn === 'white' ? 1 : -1;
  if (mate != null) {
    const m = mate * sign;
    return m > 0 ? 10000 - 10 * m : -10000 - 10 * m;
  }
  return (cp ?? 0) * sign;
}

/** 가중치 목록에서 하나 뽑기 */
function weighted(weights, random) {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = random() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r < 0) return i;
  }
  return weights.length - 1;
}

/**
 * @param {Array<{ cp: number|null, mate: number|null, pv: string[] }>} lines 엔진 후보(lines[0]이 최선)
 * @param {'white'|'black'} turn 둘 차례
 * @param {{ temperature: number, blunderRate: number }} style
 * @param {() => number} [random]
 * @returns {{ move: string, loss: number, kind: 'normal'|'blunder' } | null} 후보가 없으면 null
 */
export function pickHumanMove(lines, turn, { temperature, blunderRate }, random = Math.random) {
  const cands = lines.filter((l) => l?.pv?.length);
  if (!cands.length) return null;
  const scores = cands.map((l) => scoreFor(l, turn));
  const best = Math.max(...scores);
  const losses = scores.map((s) => Math.min(LOSS_CAP, Math.max(0, best - s)));

  const bigWeights = losses.map((l) => (l >= BIG_LOSS ? Math.exp(-l / BIG_SPREAD) : 0));
  if (bigWeights.some((w) => w > 0) && random() < blunderRate) {
    const i = weighted(bigWeights, random);
    return { move: cands[i].pv[0], loss: losses[i], kind: 'blunder' };
  }
  const i = weighted(losses.map((l) => Math.exp(-l / temperature)), random);
  return { move: cands[i].pv[0], loss: losses[i], kind: 'normal' };
}
