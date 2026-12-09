const MARK = { inaccuracy: '?!', mistake: '?', blunder: '??' };

/**
 * 수 목록(기보). 한 줄에 "번호. 백 흑".
 * @param {HTMLElement} el
 */
export function createMoveList(el) {
  el.classList.add('move-list');
  return {
    /**
     * @param {Array<{ san: string, color: 'white'|'black' }>} history
     * @param {{ current?: number, onSelect?: (ply: number) => void }} opts
     *   current: 강조할 수(1부터, 0이면 없음, 기본은 마지막 수)
     *   onSelect: 있으면 수를 눌러 그 국면으로 이동
     *   grades: 수마다 등급(없으면 null). 부정확·실수·블런더에 ?!·?·?? 표시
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
        const cell = document.createElement(onSelect ? 'button' : 'span');
        cell.className = ply === current ? 'move current' : 'move';
        cell.textContent = history[i].san;
        const mark = MARK[grades?.[i]];
        if (mark) {
          const m = document.createElement('span');
          m.className = `grade-mark grade-${grades[i]}`;
          m.textContent = mark;
          cell.append(m);
        }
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
