import { evalToWhiteWin, formatEval } from '../analysis/winrate.js';

/** 메이트가 아니면 막대가 한쪽으로 꽉 차지 않게 */
const MIN_PCT = 4;
const MAX_PCT = 96;

/**
 * 형세 막대. 넓은 화면은 보드 왼쪽 세로(아래쪽이 보드 아래쪽 색), 좁은 화면은 보드 위 가로.
 * @param {HTMLElement} el
 */
export function createEvalBar(el) {
  el.classList.add('eval-bar');
  el.innerHTML = `<div class="eval-fill"></div><span class="eval-label"></span>`;
  const label = el.querySelector('.eval-label');
  let whitePct = 50;
  let text = '';
  let whiteLeads = true;

  function draw() {
    // 세로 막대는 높이, 좁은 화면의 가로 막대는 너비로 쓴다(CSS)
    el.style.setProperty('--white', `${whitePct}%`);
    label.textContent = text;
    // 유리한 쪽 끝에 숫자를 표시
    label.classList.toggle('on-white', whiteLeads);
    label.classList.toggle('on-black', !whiteLeads);
  }

  return {
    /**
     * @param {{ cp?: number|null, mate?: number|null, result?: string, error?: string }} v
     */
    set(v) {
      el.classList.toggle('error', Boolean(v.error));
      if (v.error) {
        el.title = `형세를 볼 수 없어요: ${v.error}`;
        return;
      }
      if (v.result) {
        whitePct = v.result === '1-0' ? 100 : v.result === '0-1' ? 0 : 50;
        text = v.result === '1/2-1/2' ? '½' : v.result;
        whiteLeads = v.result !== '0-1';
        el.title = '';
      } else {
        const pct = evalToWhiteWin(v);
        whitePct = v.mate != null ? pct : Math.min(MAX_PCT, Math.max(MIN_PCT, pct));
        text = formatEval(v);
        whiteLeads = v.mate != null ? v.mate > 0 : v.cp >= 0;
        const signed = v.mate != null ? `M${v.mate}` : `${v.cp >= 0 ? '+' : ''}${(v.cp / 100).toFixed(2)}`;
        el.title = `백 기준 ${signed} (깊이 ${v.depth})`;
      }
      draw();
    },
    reset() {
      whitePct = 50;
      text = '';
      whiteLeads = true;
      el.title = '';
      draw();
    },
    /** @param {'white'|'black'} color 보드 아래쪽 색 */
    setOrientation(color) {
      el.classList.toggle('flipped', color === 'black');
    },
  };
}
