import { icon } from './icons.js';

/**
 * 대국 화면의 아이콘 버튼 줄(유리 알약). 묶음(group) 0 두기 도구 | 1 보기 | 2 대국 끝내기, 묶음 사이에 얇은 선.
 * 버튼은 알약 폭에 고르게 펼친다(빈자리가 생기지 않게).
 * 마우스를 올리거나 키보드로 옮기면 유리 방울(렌즈) 하나가 그 버튼으로 미끄러져 간다(애플 리퀴드 글래스 탭 막대처럼).
 * 항목: { id, icon, label, key?, group, disabled?, checked?, danger?, onSelect }
 *  - label은 툴팁·스크린리더용 이름, key는 툴팁에 붙는 단축키
 *  - checked가 boolean이면 켜고 끄는 버튼: aria-pressed로 보이고, 누르면 onSelect(!checked)
 * @param {HTMLElement} host
 * @param {() => Array<object | false | null | undefined>} getItems
 * @returns {{ update(): void }}
 */
export function createIconBar(host, getItems) {
  host.classList.add('icon-bar', 'glass');
  const lens = document.createElement('span');
  lens.className = 'icon-bar-lens';
  lens.setAttribute('aria-hidden', 'true');
  let lensId = null; // 렌즈가 올라가 있는 버튼
  let squishTimer = null;

  function moveLens(b) {
    if (!b || b.disabled) return hideLens();
    const first = !lens.classList.contains('on');
    lensId = b.dataset.id;
    lens.style.width = `${b.offsetWidth + 10}px`;
    lens.style.transform = `translateX(${b.offsetLeft - 5}px)`;
    if (first) {
      // 처음 나타날 때는 미끄러지지 않고 그 자리에서 맺힌다
      lens.classList.add('no-slide');
      void lens.offsetWidth;
      lens.classList.remove('no-slide');
    } else {
      // 옮겨 갈 때 물방울처럼 잠깐 옆으로 늘어난다
      lens.classList.add('squish');
      clearTimeout(squishTimer);
      squishTimer = setTimeout(() => lens.classList.remove('squish'), 260);
    }
    lens.classList.add('on');
  }
  function hideLens() {
    lensId = null;
    lens.classList.remove('on');
  }
  host.addEventListener('pointerover', (e) => moveLens(e.target.closest('button')));
  host.addEventListener('pointerleave', () => {
    if (!host.contains(document.activeElement) || !document.activeElement.matches(':focus-visible')) hideLens();
  });
  host.addEventListener('focusin', (e) => {
    if (e.target.matches(':focus-visible')) moveLens(e.target);
  });
  host.addEventListener('focusout', (e) => {
    if (!host.contains(e.relatedTarget) && !host.matches(':hover')) hideLens();
  });

  function update() {
    // 다시 그려도 키보드 포커스가 같은 버튼에 남게 한다
    const focusedId = host.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    const items = getItems().filter(Boolean);
    host.replaceChildren(lens);
    let prev = null;
    host.classList.toggle('single-group', new Set(items.map((i) => i.group)).size < 2);
    for (const item of items) {
      if (prev !== null && item.group !== prev) {
        const sep = document.createElement('span');
        sep.className = 'icon-bar-sep';
        sep.setAttribute('aria-hidden', 'true');
        host.append(sep);
      }
      prev = item.group;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = item.danger ? 'icon-btn danger' : 'icon-btn';
      b.dataset.id = item.id;
      b.innerHTML = icon(item.icon);
      b.title = item.key ? `${item.label} (${item.key})` : item.label;
      b.setAttribute('aria-label', item.label);
      b.disabled = Boolean(item.disabled);
      const isToggle = typeof item.checked === 'boolean';
      if (isToggle) b.setAttribute('aria-pressed', String(item.checked));
      b.addEventListener('click', () => {
        if (isToggle) item.onSelect?.(!item.checked);
        else item.onSelect?.();
        update();
      });
      host.append(b);
    }
    if (focusedId) {
      const b = host.querySelector(`[data-id="${focusedId}"]`);
      (b && !b.disabled ? b : host.querySelector('button:not(:disabled)'))?.focus();
    }
    // 다시 그려도 렌즈는 같은 버튼 위에(그 버튼이 막혔으면 내린다)
    if (lensId) moveLens(host.querySelector(`[data-id="${lensId}"]`));
  }
  update();
  return { update };
}
