import { evalToWhiteWin } from '../analysis/winrate.js';

const W = 300;
const H = 56;
const MARK = { mistake: 'var(--grade-mistake)', miss: 'var(--grade-miss)', blunder: 'var(--grade-blunder)' };

/**
 * 국면별 평가를 그래프 좌표로. 위쪽이 백 유리. 평가가 없는 국면은 건너뛴다.
 * @param {Array<{ cp: number|null, mate: number|null } | null | undefined>} evals 국면마다(0 = 시작 국면)
 * @returns {Array<{ ply: number, x: number, y: number }>}
 */
export function graphPoints(evals, width, height) {
  const last = Math.max(1, evals.length - 1);
  const pts = [];
  evals.forEach((ev, ply) => {
    if (!ev || (ev.cp == null && ev.mate == null)) return;
    pts.push({ ply, x: (ply / last) * width, y: height * (1 - evalToWhiteWin(ev) / 100) });
  });
  return pts;
}

/**
 * 복기 평가 그래프(얇은 흑백). 바탕은 흑, 백 승률 아래 영역은 흰색. 큰 실수에 등급 색 점, 지금 수에 세로선.
 * @param {HTMLElement} el
 * @param {{ onSelect(ply: number): void }} handlers
 */
export function createEvalGraph(el, { onSelect }) {
  el.classList.add('eval-graph');
  let count = 0;
  el.addEventListener('click', (e) => {
    if (count < 2) return;
    const r = el.getBoundingClientRect();
    const ply = Math.round(((e.clientX - r.left) / r.width) * (count - 1));
    onSelect(Math.max(0, Math.min(count - 1, ply)));
  });
  return {
    /**
     * @param {Array<object|null>} evals
     * @param {{ current: number, grades?: Array<string|null> }} opts grades[i]는 i번째 수(ply i+1로 가는 수)의 등급
     */
    render(evals, { current, grades = [] }) {
      const pts = graphPoints(evals ?? [], W, H);
      count = evals?.length ?? 0;
      el.hidden = pts.length < 2;
      if (el.hidden) return el.replaceChildren();
      const line = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      const x0 = pts[0].x.toFixed(1);
      const x1 = pts[pts.length - 1].x.toFixed(1);
      const at = (ply) => ((ply / Math.max(1, count - 1)) * W).toFixed(1);
      const marks = pts
        .filter((p) => p.ply > 0 && MARK[grades[p.ply - 1]])
        .map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.5" fill="${MARK[grades[p.ply - 1]]}" stroke="#fff" stroke-width="1"/>`)
        .join('');
      el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
        <polygon points="${x0},${H} ${line} ${x1},${H}" fill="#fff"/>
        <polyline points="${line}" fill="none" stroke="#111" stroke-width="1" vector-effect="non-scaling-stroke"/>
        <line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" stroke="rgba(0,0,0,.12)" vector-effect="non-scaling-stroke"/>
        <line x1="${at(current)}" x2="${at(current)}" y1="0" y2="${H}" stroke="#111" stroke-width="1" vector-effect="non-scaling-stroke"/>
        ${marks}
      </svg>`;
    },
  };
}
