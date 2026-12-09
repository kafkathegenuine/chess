const SHOW_MS = 3200;

/**
 * 화면 아래에 짧은 알림을 띄운다. 한 번에 하나만 보인다.
 * @param {string} text
 * @param {{ persist?: boolean }} opts persist면 닫을 때까지 남는다(저장 실패처럼 계속 알아야 하는 것)
 * @returns {() => void} 닫기
 */
export function showToast(text, { persist = false } = {}) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = text;
  document.body.append(el);
  const timer = persist ? null : setTimeout(() => el.remove(), SHOW_MS);
  return () => {
    clearTimeout(timer);
    el.remove();
  };
}
