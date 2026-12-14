import { navigate } from '../router.js';

/**
 * 대국 결과 카드에 띄울 3D 기물: 승패면 킹 하나, 무승부면 둘.
 * @param {string} result '1-0' | '0-1' | '1/2-1/2'
 * @returns {Array<'king'>}
 */
export function resultPieces(result) {
  return result === '1/2-1/2' ? ['king', 'king'] : ['king'];
}

const DOWN_EVENTS = ['pointerdown', 'mousedown', 'touchstart'];

/**
 * 대국이 그 자리에서 끝났을 때 보드 위에 띄우는 유리 카드. 저절로 닫히지 않는다.
 * 바깥 누르기·Esc로 닫고, 닫는 누름은 보드로 가지 않는다(로비 팝업과 같은 방식).
 * @param {HTMLElement} host 카드를 넣을 곳(화면 루트)
 * @param {{ title: string, subtitle: string, result: string, onReview(): void, onAgain(): void }} opts
 * @returns {() => void} 닫기(3D 정리 포함). 여러 번 불러도 된다.
 */
export function openResultCard(host, { title, subtitle, result, onReview, onAgain }) {
  const el = document.createElement('div');
  el.className = 'result-card';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', title);
  el.innerHTML = `
    <div class="result-piece" data-piece aria-hidden="true"></div>
    <strong class="result-title"></strong>
    <span class="result-sub"></span>
    <button type="button" class="btn btn-primary btn-wide" data-review>복기하기</button>
    <div class="action-links result-links">
      <button type="button" class="link" data-again>다시 하기</button>
      <button type="button" class="link" data-home>홈으로</button>
    </div>`;
  el.querySelector('.result-title').textContent = title;
  el.querySelector('.result-sub').textContent = subtitle;
  host.append(el);

  let closed = false;
  let swallowUntil = 0; // 닫은 누름에 딸려 오는 mousedown·touchstart도 막는다
  let stage = null;

  const onDown = (e) => {
    if (!closed && el.contains(e.target)) return;
    if (closed) {
      if (performance.now() < swallowUntil) {
        e.stopPropagation();
        e.preventDefault();
      }
      return;
    }
    e.stopPropagation();
    e.preventDefault();
    swallowUntil = performance.now() + 400;
    close(false);
  };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
  };

  function close(unhookNow = true) {
    if (!closed) {
      closed = true;
      el.remove();
      document.removeEventListener('keydown', onKey);
      stage?.destroy();
      stage = null;
    }
    if (unhookNow || performance.now() >= swallowUntil) unhook();
    else setTimeout(unhook, 450);
  }
  function unhook() {
    for (const t of DOWN_EVENTS) document.removeEventListener(t, onDown, true);
  }

  for (const t of DOWN_EVENTS) document.addEventListener(t, onDown, { capture: true, passive: false });
  document.addEventListener('keydown', onKey);
  el.querySelector('[data-review]').addEventListener('click', () => {
    close();
    onReview();
  });
  el.querySelector('[data-again]').addEventListener('click', () => {
    close();
    onAgain();
  });
  el.querySelector('[data-home]').addEventListener('click', () => {
    close();
    navigate('#/');
  });

  import('../home3d/single.js')
    .then(({ mountPiece }) => mountPiece(el.querySelector('[data-piece]'), { pieces: resultPieces(result), face: 0.15, sway: 0.25 }))
    .then((s) => (closed ? s.destroy() : (stage = s)))
    .catch(() => el.classList.add('no-piece'));

  return () => close();
}
