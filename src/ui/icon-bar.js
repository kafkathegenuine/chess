import { icon } from './icons.js';
import { refractGlass } from './glass-refraction.js';

/**
 * 대국 화면의 아이콘 버튼 줄(유리 알약). 묶음(group) 0 두기 도구 | 1 보기 | 2 대국 끝내기, 묶음 사이에 얇은 선.
 * 버튼은 알약 폭에 고르게 펼친다(빈자리가 생기지 않게).
 * 마우스를 올리거나 키보드로 옮기면 유리 방울(렌즈) 하나가 그 버튼으로 미끄러져 간다(애플 리퀴드 글래스 탭 막대처럼).
 * 항목: { id, icon, label, key?, group, disabled?, checked?, danger?, onSelect }
 *  - label은 툴팁·스크린리더용 이름, key는 툴팁에 붙는 단축키
 *  - checked가 boolean이면 켜고 끄는 버튼: aria-pressed로 보이고, 누르면 onSelect(!checked)
 * @param {HTMLElement} host
 * @param {() => Array<object | false | null | undefined>} getItems
 * @param {{ glass?: boolean }} [opts] glass: false면 유리 알약 없이 아이콘만 한 줄(기보 위 보조 버튼)
 * @returns {{ update(): void, destroy(): void }}
 */
export function createIconBar(host, getItems, { glass = true } = {}) {
  host.classList.add('icon-bar');
  if (glass) host.classList.add('glass');
  else host.classList.add('plain');
  // 네비게이션 바와 같은 굴절 유리(크롬 계열만, 나머지는 CSS 유리)
  const refraction = glass ? refractGlass(host) : null;
  const lens = document.createElement('span');
  lens.className = 'icon-bar-lens';
  lens.setAttribute('aria-hidden', 'true');
  let lensId = null; // 렌즈가 올라가 있는 버튼
  let squishTimer = null;

  /**
   * 방울을 버튼 b 위로. 위치는 CSS translate로 준다: transform으로 주면 늘어나는(scale) 효과가 이동 거리까지 키워
   * 방울이 버튼보다 더 멀리 튀었다 돌아온다.
   * @param {boolean} animate false면 미끄러지지 않고 조용히 맞춘다(버튼을 다시 그렸을 때)
   */
  function moveLens(b, animate = true) {
    if (!b || b.disabled) return hideLens();
    const shown = lens.classList.contains('on');
    if (shown && lensId === b.dataset.id && animate) return; // 같은 버튼 안에서 아이콘 선을 넘나드는 것은 무시
    lensId = b.dataset.id;
    const slide = shown && animate;
    if (!slide) lens.classList.add('no-slide');
    lens.style.width = `${b.offsetWidth + 10}px`;
    lens.style.translate = `${b.offsetLeft - 5}px 0`;
    if (!slide) {
      // 처음 나타날 때·다시 그릴 때는 그 자리에 바로 놓는다
      void lens.offsetWidth;
      lens.classList.remove('no-slide');
    } else {
      // 옮겨 가는 동안 살짝 부푼다(색은 그대로)
      lens.classList.add('squish');
      clearTimeout(squishTimer);
      squishTimer = setTimeout(() => lens.classList.remove('squish'), 220);
    }
    lens.classList.add('on');
  }
  function hideLens() {
    lensId = null;
    lens.classList.remove('on');
  }
  // 버튼 사이 틈이나 흐린 버튼 위를 지날 때는 방울을 그 자리에 둔다(꺼졌다 켜지며 깜빡이지 않게). 줄을 벗어나야 사라진다
  host.addEventListener('pointerover', (e) => {
    const b = e.target.closest('button');
    if (b && !b.disabled) moveLens(b);
  });
  host.addEventListener('pointerleave', () => {
    if (!host.contains(document.activeElement) || !document.activeElement.matches(':focus-visible')) hideLens();
  });
  host.addEventListener('focusin', (e) => {
    if (e.target.matches(':focus-visible')) moveLens(e.target);
  });
  host.addEventListener('focusout', (e) => {
    if (!host.contains(e.relatedTarget) && !host.matches(':hover')) hideLens();
  });

  // 버튼은 id마다 한 번 만들어 두고, 다시 그릴 때는 바뀐 것만 고친다.
  // 통째로 새로 만들면 누르는 도중(코치 평가가 도착할 때 등) 버튼이 바뀌어 클릭이 씹히고 마우스 올림도 풀린다.
  const buttons = new Map(); // id → { el, item }
  let layout = ''; // 지금 놓인 버튼 순서·묶음

  function button(id) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.id = id;
    b.addEventListener('click', () => {
      const { item } = buttons.get(id);
      if (typeof item.checked === 'boolean') item.onSelect?.(!item.checked);
      else item.onSelect?.();
      update();
    });
    return b;
  }

  function fill(b, item) {
    const set = (k, v) => {
      if (b.dataset[k] !== v) {
        b.dataset[k] = v;
        return true;
      }
      return false;
    };
    if (set('icon', item.icon)) b.innerHTML = icon(item.icon);
    // badge: 아이콘 모서리의 작은 숫자(봇전 힌트에 남은 스타 등)
    let badge = b.querySelector('.ib-badge');
    if (item.badge != null && !badge) b.append((badge = Object.assign(document.createElement('span'), { className: 'ib-badge' })));
    if (item.badge == null) badge?.remove();
    else {
      badge.textContent = item.badge;
      badge.setAttribute('aria-hidden', 'true');
    }
    b.className = `icon-btn${item.danger ? ' danger' : ''}${item.waiting ? ' waiting' : ''}`; // waiting: 눌렀고 답을 기다리는 중(아이콘이 깜빡인다)
    if (item.waiting) b.setAttribute('aria-busy', 'true');
    else b.removeAttribute('aria-busy');
    b.title = item.key ? `${item.label} (${item.key})` : item.label;
    b.setAttribute('aria-label', item.label);
    b.disabled = Boolean(item.disabled);
    if (typeof item.checked === 'boolean') b.setAttribute('aria-pressed', String(item.checked));
    else b.removeAttribute('aria-pressed');
  }

  function update() {
    const items = getItems().filter(Boolean);
    host.classList.toggle('single-group', new Set(items.map((i) => i.group)).size < 2);
    for (const item of items) {
      let entry = buttons.get(item.id);
      if (!entry) buttons.set(item.id, (entry = { el: button(item.id), item }));
      entry.item = item;
      fill(entry.el, item);
    }
    const next = items.map((i) => `${i.group}:${i.id}`).join(' ');
    if (next !== layout) {
      // 버튼이 늘거나 줄었을 때만 다시 놓는다(포커스는 같은 버튼에 남는다)
      layout = next;
      const focused = host.contains(document.activeElement) ? document.activeElement : null;
      const ids = new Set(items.map((i) => i.id));
      for (const id of [...buttons.keys()]) if (!ids.has(id)) buttons.delete(id);
      const kids = [lens];
      let prev = null;
      for (const item of items) {
        if (prev !== null && item.group !== prev) {
          const sep = document.createElement('span');
          sep.className = 'icon-bar-sep';
          sep.setAttribute('aria-hidden', 'true');
          kids.push(sep);
        }
        prev = item.group;
        kids.push(buttons.get(item.id).el);
      }
      host.replaceChildren(...kids);
      if (focused && !host.contains(focused)) host.querySelector('button:not(:disabled)')?.focus();
      else focused?.focus();
    }
    // 렌즈는 같은 버튼 위에(그 버튼이 막혔거나 없어졌으면 내린다)
    if (lensId) moveLens(buttons.get(lensId)?.el, false);
  }
  update();
  return { update, destroy: () => refraction?.destroy() };
}
