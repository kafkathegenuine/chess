/**
 * UCI 출력 한 줄 해석. 점수는 백 기준으로 바꿔 돌려준다
 * (엔진은 둘 차례인 쪽 기준으로 점수를 준다).
 */

/**
 * @param {string} line
 * @param {'white'|'black'} turn 분석 중인 국면에서 둘 차례
 * @returns {{ depth: number, multipv: number, cp: number|null, mate: number|null, pv: string[] } | null}
 */
export function parseInfo(line, turn) {
  if (!line.startsWith('info ')) return null;
  const t = line.split(/\s+/);
  const scoreAt = t.indexOf('score');
  if (scoreAt < 0) return null;

  const sign = turn === 'black' ? -1 : 1;
  const kind = t[scoreAt + 1];
  const value = Number(t[scoreAt + 2]);
  const num = (key, dflt) => {
    const i = t.indexOf(key);
    return i < 0 ? dflt : Number(t[i + 1]);
  };
  const pvAt = t.indexOf('pv');

  return {
    depth: num('depth', 0),
    multipv: num('multipv', 1),
    cp: kind === 'cp' ? value * sign || 0 : null,
    mate: kind === 'mate' ? value * sign || 0 : null,
    pv: pvAt < 0 ? [] : t.slice(pvAt + 1),
  };
}

/**
 * @returns {string|null|undefined} 수, (none)이면 null, bestmove 줄이 아니면 undefined
 */
export function parseBestmove(line) {
  const m = /^bestmove (\S+)/.exec(line);
  if (!m) return undefined;
  return m[1] === '(none)' ? null : m[1];
}
