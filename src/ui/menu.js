import { icon } from './icons.js';

/**
 * ⋯ 버튼과 팝업 메뉴. 항목은 열 때마다 getItems()로 새로 만든다(상태가 바뀌어도 맞게).
 * 바깥을 누르거나 Esc를 누르면 닫힌다. 메뉴는 보드 기물보다 위 층에 뜬다(.menu-pop z-index).
 *
 * 항목: { label, icon?, onSelect?, checked?, disabled?, separator? }
 *   checked가 boolean이면 켜고 끄는 항목(누르면 onSelect(!checked), 메뉴는 열린 채로 둔다)
 * @param {HTMLElement} host 버튼을 넣을 요소
 * @param {() => Array<object>} getItems
 * @param {{ placement?: 'up'|'down', align?: 'left'|'right', label?: string, trigger?: string, triggerClass?: string }} opts
 *   trigger: ⋯ 대신 버튼 안에 넣을 HTML (예: 프로필)
 */
export function createMenu(
  host,
  getItems,
  { placement = 'up', align = 'right', label = '메뉴', trigger = null, triggerClass = 'icon-btn' } = {},
) {
  const wrap = document.createElement('div');
  wrap.className = 'menu';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = triggerClass;
  btn.title = label;
  btn.setAttribute('aria-label', label);
  btn.setAttribute('aria-haspopup', 'menu');
  btn.setAttribute('aria-expanded', 'false');
  btn.innerHTML = trigger ?? icon('more');
  const pop = document.createElement('div');
  pop.className = `menu-pop ${placement} ${align}`;
  pop.setAttribute('role', 'menu');
  pop.hidden = true;
  wrap.append(btn, pop);
  host.append(wrap);

  function render() {
    pop.replaceChildren();
    for (const item of getItems()) {
      if (!item) continue;
      if (item.separator) {
        pop.append(document.createElement('hr'));
        continue;
      }
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'menu-item';
      b.disabled = Boolean(item.disabled);
      const isToggle = typeof item.checked === 'boolean';
      b.setAttribute('role', isToggle ? 'menuitemcheckbox' : 'menuitem');
      if (isToggle) b.setAttribute('aria-checked', String(item.checked));
      b.innerHTML = `${item.icon ? icon(item.icon) : '<span class="menu-icon-gap"></span>'}<span class="menu-label"></span>${
        isToggle ? `<span class="switch${item.checked ? ' on' : ''}" aria-hidden="true"></span>` : ''
      }`;
      b.querySelector('.menu-label').textContent = item.label;
      b.addEventListener('click', () => {
        if (isToggle) {
          item.onSelect?.(!item.checked);
          render(); // 켠 상태를 바로 보여주고 메뉴는 열어 둔다
          return;
        }
        close();
        item.onSelect?.();
      });
      pop.append(b);
    }
  }

  function open() {
    render();
    pop.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', onOutside, true);
    document.addEventListener('keydown', onKey, true);
    pop.querySelector('.menu-item:not(:disabled)')?.focus();
  }

  function close() {
    if (pop.hidden) return;
    pop.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', onOutside, true);
    document.removeEventListener('keydown', onKey, true);
  }

  const onOutside = (e) => {
    if (!wrap.contains(e.target)) close();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
      btn.focus();
    }
  };

  btn.addEventListener('click', () => (pop.hidden ? open() : close()));

  return {
    button: btn,
    close,
    get isOpen() {
      return !pop.hidden;
    },
    destroy() {
      close();
      wrap.remove();
    },
  };
}
