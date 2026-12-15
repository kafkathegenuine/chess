const SHOW_MS = 3200;

/**
 * 화면 아래에 짧은 알림을 띄운다. 한 번에 하나만 보인다.
 * @param {string} text
 * @param {{ persist?: boolean, action?: { text: string, onClick: () => void } }} opts
 *  persist면 닫을 때까지 남는다(저장 실패처럼 계속 알아야 하는 것). action은 알림 끝에 붙는 버튼(누르면 알림도 닫힌다)
 * @returns {() => void} 닫기
 */
export function showToast(text, { persist = false, action = null } = {}) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = text;
  if (action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast-action';
    b.textContent = action.text;
    b.addEventListener('click', () => {
      el.remove();
      action.onClick();
    });
    el.append(b);
  }
  document.body.append(el);
  // 버튼이 있으면 누를 시간을 조금 더 준다
  const timer = persist ? null : setTimeout(() => el.remove(), action ? SHOW_MS * 2 : SHOW_MS);
  return () => {
    clearTimeout(timer);
    el.remove();
  };
}
