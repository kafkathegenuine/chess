/**
 * 화면 아래 캡션 링크 줄(⋯ 메뉴를 대신한다). 항목 모양은 menu.js와 같다:
 * { label, onSelect?, checked?, disabled?, separator? } — separator는 무시한다.
 * checked가 boolean이면 켜고 끄는 항목: 글자에 켜짐/꺼짐을 붙이고, 누르면 onSelect(!checked).
 */

/** @param {{ label: string, checked?: boolean }} item */
export function linkLabel({ label, checked }) {
  if (typeof checked !== 'boolean') return label;
  return `${label} ${checked ? '켜짐' : '꺼짐'}`;
}

/**
 * @param {HTMLElement} host
 * @param {() => Array<object | false | null | undefined>} getItems
 * @returns {{ update(): void }}
 */
export function createActionLinks(host, getItems) {
  host.classList.add('action-links');
  function update() {
    host.replaceChildren();
    for (const item of getItems()) {
      if (!item || item.separator) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'link';
      b.textContent = linkLabel(item);
      b.disabled = Boolean(item.disabled);
      const isToggle = typeof item.checked === 'boolean';
      if (isToggle) {
        b.setAttribute('role', 'switch');
        b.setAttribute('aria-checked', String(item.checked));
      }
      b.addEventListener('click', () => {
        if (isToggle) item.onSelect?.(!item.checked);
        else item.onSelect?.();
        update();
      });
      host.append(b);
    }
  }
  update();
  return { update };
}
