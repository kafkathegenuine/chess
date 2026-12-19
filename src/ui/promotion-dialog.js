import { openModal } from './dialog.js';

const PIECES = [
  ['q', 'queen', '퀸'],
  ['r', 'rook', '룩'],
  ['b', 'bishop', '비숍'],
  ['n', 'knight', '나이트'],
];

/**
 * 승격할 기물을 고르게 한다. 기물 그림은 보드와 같은 CSS(styles/pieces.css)를 그대로 쓴다.
 * @param {'white'|'black'} color
 * @returns {Promise<'q'|'r'|'b'|'n'|null>} null = 취소
 */
export function choosePromotion(color) {
  return openModal((box, close) => {
    box.classList.add('promotion');
    const h = document.createElement('h2');
    h.textContent = '승격할 기물';
    const row = document.createElement('div');
    row.className = 'promotion-choices cg-wrap';
    for (const [code, role, label] of PIECES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'promotion-choice';
      b.title = label;
      b.setAttribute('aria-label', label);
      const piece = document.createElement('piece');
      piece.className = `${role} ${color}`;
      b.append(piece);
      b.addEventListener('click', () => close(code));
      if (code === 'q') b.dataset.autofocus = '';
      row.append(b);
    }
    box.append(h, row); // Esc나 바깥을 누르면 취소
  });
}
