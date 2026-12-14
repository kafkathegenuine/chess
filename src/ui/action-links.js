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
 * 다시 그린 뒤 포커스를 돌려줄 자리. 같은 이름(label)의 링크가 있으면 그것, 없으면 같은 순번(끝을 넘으면 마지막).
 * @param {string[]} oldLabels @param {number} focused 포커스가 있던 순번(-1이면 없음) @param {string[]} newLabels
 */
export function refocusIndex(oldLabels, focused, newLabels) {
  if (focused < 0 || newLabels.length === 0) return -1;
  const same = newLabels.indexOf(oldLabels[focused]);
  return same >= 0 ? same : Math.min(focused, newLabels.length - 1);
}

/**
 * @param {HTMLElement} host
 * @param {() => Array<object | false | null | undefined>} getItems
 * @returns {{ update(): void }}
 */
export function createActionLinks(host, getItems) {
  host.classList.add('action-links');
  let labels = [];
  function update() {
    // 키보드로 링크를 누른 뒤나 화면이 다시 그려질 때 포커스가 body로 빠지지 않게 돌려준다
    const focused = [...host.children].indexOf(document.activeElement);
    const items = getItems().filter((item) => item && !item.separator);
    const nextLabels = items.map((item) => item.label);
    const target = refocusIndex(labels, focused, nextLabels);
    labels = nextLabels;
    host.replaceChildren();
    for (const item of items) {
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
    if (target >= 0) {
      const b = host.children[target];
      // 사라진 링크 대신 고른 것이 막혀 있으면 포커스를 줄 수 없다: 막히지 않은 첫 링크
      const pick = b.disabled ? [...host.children].find((x) => !x.disabled) : b;
      pick?.focus();
    }
  }
  update();
  return { update };
}
