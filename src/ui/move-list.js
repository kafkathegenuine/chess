import { gradeIcon, ICON_IN_MOVES } from './grade-icons.js';
import { GRADE_LABEL } from '../analysis/classify.js';

/**
 * 기물 아이콘 표기(피규린). 백은 속이 찬 모양, 흑은 테두리 모양(어두운 배경에서 백·흑이 갈린다).
 * 폰은 글자가 없으니 그대로 둔다.
 */
const FIGURINE = {
  white: { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞' },
  black: { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘' },
};

/** SAN의 기물 글자를 아이콘으로: "Nxf7" → [♞]["xf7"], "e8=Q+" → ["e8="][♛]["+"] */
function sanParts(san, color) {
  const fig = FIGURINE[color];
  const parts = [];
  let text = '';
  for (let i = 0; i < san.length; i++) {
    const ch = san[i];
    // 캐슬링(O-O)은 글자 그대로. 기물 글자는 맨 앞이나 승격(=) 뒤에만 온다
    if (fig[ch] && (i === 0 || san[i - 1] === '=')) {
      if (text) parts.push({ text });
      text = '';
      parts.push({ piece: fig[ch] });
    } else {
      text += ch;
    }
  }
  if (text) parts.push({ text });
  return parts;
}

/**
 * 수 목록(기보). 한 줄에 "번호. 백 흑". 수마다 [등급 아이콘][기물 아이콘 표기], 글자는 등급 색.
 * @param {HTMLElement} el
 */
export function createMoveList(el) {
  el.classList.add('move-list');
  return {
    /**
     * @param {Array<{ san: string, color: 'white'|'black' }>} history
     * @param {{ current?: number, onSelect?: (ply: number) => void, grades?: Array<string|null> }} opts
     *   current: 강조할 수(1부터, 0이면 없음, 기본은 마지막 수)
     *   onSelect: 있으면 수를 눌러 그 국면으로 이동
     *   grades: 수마다 등급(없으면 null)
     */
    render(history, { current = history.length, onSelect, grades } = {}) {
      el.replaceChildren();
      if (!history.length) return;
      const ol = document.createElement('ol');
      // 흑 차례에서 시작한 기록은 첫 줄의 백 칸을 비운다
      const offset = history[0].color === 'black' ? 1 : 0;
      let li = null;
      let currentEl = null;
      for (let i = 0; i < history.length; i++) {
        const slot = i + offset;
        if (slot % 2 === 0 || !li) {
          li = document.createElement('li');
          const no = document.createElement('span');
          no.className = 'move-no';
          no.textContent = `${Math.floor(slot / 2) + 1}.`;
          li.append(no);
          if (slot % 2 === 1) li.append(document.createElement('span'));
          ol.append(li);
        }
        const ply = i + 1;
        const grade = grades?.[i] ?? null;
        const cell = document.createElement(onSelect ? 'button' : 'span');
        cell.className = `move${ply === current ? ' current' : ''}${grade ? ` g-${grade}` : ''}`;

        const icon = document.createElement('span');
        icon.className = 'move-icon';
        if (grade && ICON_IN_MOVES.has(grade)) icon.innerHTML = gradeIcon(grade);
        const san = document.createElement('span');
        san.className = 'san';
        for (const p of sanParts(history[i].san, history[i].color)) {
          if (p.piece) {
            const f = document.createElement('span');
            f.className = 'fig';
            f.textContent = p.piece;
            san.append(f);
          } else {
            san.append(p.text);
          }
        }
        cell.append(icon, san);
        cell.setAttribute('aria-label', grade ? `${history[i].san}, ${GRADE_LABEL[grade]}` : history[i].san);

        if (onSelect) {
          cell.type = 'button';
          cell.addEventListener('click', () => onSelect(ply));
        }
        if (ply === current) currentEl = cell;
        li.append(cell);
      }
      el.append(ol);
      // 페이지 전체가 아니라 목록 안에서만 스크롤 (.move-list는 position: relative)
      if (!currentEl) {
        el.scrollTop = 0;
      } else {
        const top = currentEl.offsetTop;
        const bottom = top + currentEl.offsetHeight;
        if (top < el.scrollTop) el.scrollTop = top - 4;
        else if (bottom > el.scrollTop + el.clientHeight) el.scrollTop = bottom - el.clientHeight + 4;
      }
    },
  };
}
