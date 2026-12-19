import { refractGlass } from './glass-refraction.js';

/**
 * 앱 내부 모달(리퀴드 글라스). 브라우저 alert/confirm 대신 쓴다.
 * open()은 내용 요소를 받아 { close(value), promise }를 돌려준다.
 */
export function openModal(build, { dismissValue = null } = {}) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  const box = document.createElement('div');
  box.className = 'modal glass';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  overlay.append(box);

  let resolve;
  const promise = new Promise((r) => (resolve = r));
  let glass = null;
  const close = (value) => {
    document.removeEventListener('keydown', onKey);
    glass?.destroy();
    overlay.remove();
    resolve(value);
  };
  const onKey = (e) => {
    if (e.key === 'Escape') close(dismissValue);
  };
  overlay.addEventListener('mousedown', (e) => {
    if (e.target === overlay) close(dismissValue);
  });
  document.addEventListener('keydown', onKey);

  build(box, close);
  document.body.append(overlay);
  glass = refractGlass(box);
  box.querySelector('[data-autofocus]')?.focus();
  return promise;
}

function button(text, cls, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}

/** @returns {Promise<boolean>} */
export function confirmDialog({ title, message = '', okText = '확인', cancelText = '취소' }) {
  return openModal(
    (box, close) => {
      const h = document.createElement('h2');
      h.textContent = title;
      const p = document.createElement('p');
      p.textContent = message;
      const actions = document.createElement('div');
      actions.className = 'modal-actions';
      const ok = button(okText, 'btn btn-primary', () => close(true));
      ok.dataset.autofocus = '';
      actions.append(button(cancelText, 'btn', () => close(false)), ok);
      box.append(h, ...(message ? [p] : []), actions);
    },
    { dismissValue: false },
  );
}

/**
 * 네/아니요 질문. 바깥을 누르거나 Esc로 닫으면 null(아무것도 하지 않음).
 * @returns {Promise<boolean | null>}
 */
export function askDialog({ title, message = '', yesText = '네', noText = '아니요' }) {
  return openModal(
    (box, close) => {
      const h = document.createElement('h2');
      h.textContent = title;
      const p = document.createElement('p');
      p.textContent = message;
      const actions = document.createElement('div');
      actions.className = 'modal-actions';
      const yes = button(yesText, 'btn btn-primary', () => close(true));
      yes.dataset.autofocus = '';
      actions.append(button(noText, 'btn', () => close(false)), yes);
      box.append(h, ...(message ? [p] : []), actions);
    },
    { dismissValue: null },
  );
}

/** @returns {Promise<void>} */
export function alertDialog({ title, message = '', okText = '확인' }) {
  return openModal(
    (box, close) => {
      const h = document.createElement('h2');
      h.textContent = title;
      const p = document.createElement('p');
      p.textContent = message;
      const actions = document.createElement('div');
      actions.className = 'modal-actions';
      const ok = button(okText, 'btn btn-primary', () => close());
      ok.dataset.autofocus = '';
      actions.append(ok);
      box.append(h, ...(message ? [p] : []), actions);
    },
    { dismissValue: undefined },
  );
}

export { button };
