/**
 * 버튼으로 된 라디오 그룹. 방향키로도 고를 수 있다.
 * @param {HTMLElement} el
 * @param {Array<{ value: any, label: string, html: string }>} options
 */
export function radioGroup(el, options, selected, onChange) {
  const buttons = options.map((o) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'option';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-label', o.label);
    b.title = o.label;
    b.innerHTML = o.html;
    b.addEventListener('click', () => select(o.value));
    el.append(b);
    return b;
  });

  function mark() {
    options.forEach((o, i) => {
      const on = o.value === selected;
      buttons[i].setAttribute('aria-checked', String(on));
      buttons[i].tabIndex = on ? 0 : -1;
    });
  }

  function select(value, focus = false) {
    const changed = value !== selected;
    selected = value;
    mark();
    if (focus) buttons[options.findIndex((o) => o.value === value)].focus();
    if (changed) onChange(value);
  }

  el.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = options.findIndex((o) => o.value === selected);
    select(options[(i + step + options.length) % options.length].value, true);
  });

  mark();
  return { set: (value) => { selected = value; mark(); }, disable: (on) => buttons.forEach((b) => (b.disabled = on)) };
}
