import { refractGlass } from './glass-refraction.js';

const SHOW_MS = 3200;

/**
 * 화면 아래에 짧은 알림을 띄운다. 한 번에 하나만 보인다.
 * @param {string} text
 * @param {{ persist?: boolean, action?: { text: string, onClick: () => void } }} opts
 *  persist면 닫을 때까지 남는다(저장 실패처럼 계속 알아야 하는 것). action은 알림 끝에 붙는 버튼(누르면 알림도 닫힌다)
 * @returns {() => void} 닫기
 */
let closeCurrent = null;

export function showToast(text, { persist = false, action = null } = {}) {
  closeCurrent?.();
  const el = document.createElement('div');
  el.className = 'toast glass'; // 리퀴드 글라스
  el.setAttribute('role', 'status');
  el.textContent = text;
  if (action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast-action';
    b.textContent = action.text;
    b.addEventListener('click', () => {
      close();
      action.onClick();
    });
    el.append(b);
  }
  let timer = null;
  let glass = null;
  function close() {
    clearTimeout(timer);
    glass?.destroy();
    el.remove();
    if (closeCurrent === close) closeCurrent = null;
  }
  closeCurrent = close;
  document.body.append(el);
  glass = refractGlass(el);
  // 버튼이 있으면 누를 시간을 조금 더 준다
  if (!persist) timer = setTimeout(close, action ? SHOW_MS * 2 : SHOW_MS);
  return close;
}
