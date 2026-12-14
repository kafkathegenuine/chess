import { gradeIcon, ICON_IN_MOVES } from './grade-icons.js';
import { GRADE_LABEL } from '../analysis/classify.js';

const ROLE = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' };

/**
 * SAN을 [기물 그림][나머지 글자]로: "Nf3" → knight + "f3", "exd5" → pawn + "exd5", 캐슬링은 그림 없음.
 * @param {string} san
 * @returns {{ role: 'pawn'|'knight'|'bishop'|'rook'|'queen'|'king'|null, text: string }}
 */
export function sanLabel(san) {
  if (san.startsWith('O-O')) return { role: null, text: san };
  const role = ROLE[san[0]];
  return role ? { role, text: san.slice(1) } : { role: 'pawn', text: san };
}

/**
 * 기보 행: 번호 | 백 | 흑. 값은 history 인덱스(없으면 null). 흑 차례에서 시작하면 첫 줄 백 칸이 빈다.
 * @param {Array<{ color: 'white'|'black' }>} history
 * @returns {Array<{ no: number, white: number|null, black: number|null }>}
 */
export function moveRows(history) {
  const rows = [];
  const offset = history[0]?.color === 'black' ? 1 : 0;
  for (let i = 0; i < history.length; i++) {
    const slot = i + offset;
    if (slot % 2 === 0 || !rows.length) rows.push({ no: Math.floor(slot / 2) + 1, white: null, black: null });
    rows[rows.length - 1][slot % 2 === 0 ? 'white' : 'black'] = i;
  }
  return rows;
}

/**
 * 수 목록(기보). 한 줄에 "번호 | 백 | 흑", 수마다 [기물 그림][칸] 뒤에 등급 아이콘.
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
      const list = document.createElement('div');
      list.className = 'move-rows';
      let currentEl = null;

      const cellFor = (i) => {
        if (i === null) return document.createElement('span');
        const ply = i + 1;
        const m = history[i];
        const grade = grades?.[i] ?? null;
        const cell = document.createElement(onSelect ? 'button' : 'span');
        cell.className = `move${ply === current ? ' current' : ''}`;
        const { role, text } = sanLabel(m.san);
        if (role) {
          const fig = document.createElement('span');
          fig.className = 'cg-wrap fig';
          fig.innerHTML = `<piece class="${role} ${m.color}"></piece>`;
          cell.append(fig);
        }
        const san = document.createElement('span');
        san.className = 'san';
        san.textContent = text;
        cell.append(san);
        if (grade && ICON_IN_MOVES.has(grade)) {
          const icon = document.createElement('span');
          icon.className = 'move-icon';
          icon.innerHTML = gradeIcon(grade);
          cell.append(icon);
        }
        cell.setAttribute('aria-label', grade ? `${m.san}, ${GRADE_LABEL[grade]}` : m.san);
        if (onSelect) {
          cell.type = 'button';
          cell.addEventListener('click', () => onSelect(ply));
        }
        if (ply === current) currentEl = cell;
        return cell;
      };

      for (const r of moveRows(history)) {
        const row = document.createElement('div');
        row.className = 'move-row';
        const no = document.createElement('span');
        no.className = 'move-no';
        no.textContent = String(r.no);
        row.append(no, cellFor(r.white), cellFor(r.black));
        list.append(row);
      }
      el.append(list);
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
