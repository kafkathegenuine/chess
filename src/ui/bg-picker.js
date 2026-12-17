import { getPref, setPref } from '../prefs.js';
import { HOME_BACKGROUNDS, homeBackground } from './home-backgrounds.js';
import { icon } from './icons.js';

/**
 * 홈 아래 알약 안의 배경 고르기 아이콘. 누르면 알약 위로 작은 유리 팝업(배경 미리보기와 이름).
 * 고르면 바로 바뀌고 이 브라우저에 저장한다. 바깥을 누르거나 Esc면 닫힌다.
 * 로비 팝업과 동시에 열리지 않게, 열 때 'home-pop-open'을 알리고 다른 팝업이 열리면 닫는다.
 * @param {HTMLElement} host 아이콘을 넣을 곳
 * @param {{ popHost: HTMLElement, onChange(id: string): void }} opts popHost: 팝업을 넣을 곳(알약 바깥)
 * @returns {() => void} 해제
 */
export function mountBgPicker(host, { popHost, onChange }) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'dock-btn bg-btn';
  btn.title = '배경';
  btn.setAttribute('aria-label', '배경 바꾸기');
  btn.setAttribute('aria-haspopup', 'dialog');
  btn.setAttribute('aria-expanded', 'false');
  btn.innerHTML = icon('wallpaper', 20);
  host.append(btn);

  const pop = document.createElement('div');
  pop.className = 'bg-pop';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', '배경');
  pop.hidden = true;
  pop.innerHTML = '<div class="bg-choices" role="radiogroup" aria-label="배경"></div>';
  popHost.append(pop);
  const wrap = pop.firstChild;

  function render() {
    const current = homeBackground(getPref('homeBg')).id;
    wrap.replaceChildren();
    for (const bg of HOME_BACKGROUNDS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'bg-choice';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(bg.id === current));
      b.innerHTML = '<span class="bg-swatch"></span><span class="bg-name"></span>';
      b.firstChild.style.background = bg.swatch;
      b.lastChild.textContent = bg.name;
      b.addEventListener('click', () => {
        setPref('homeBg', bg.id);
        onChange(bg.id);
        render();
      });
      wrap.append(b);
    }
  }

  const isOpen = () => !pop.hidden;
  function open() {
    render();
    pop.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    window.dispatchEvent(new CustomEvent('home-pop-open', { detail: 'bg' }));
    pop.querySelector('[aria-checked="true"]')?.focus();
  }
  function close() {
    pop.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
  }
  btn.addEventListener('click', () => (isOpen() ? close() : open()));
  // 바깥을 눌러 닫을 때 그 누름은 여기서 끝낸다(뒤의 회전판이 기물 누름으로 받지 않게)
  const onDocDown = (e) => {
    if (!isOpen() || btn.contains(e.target) || pop.contains(e.target)) return;
    e.stopPropagation();
    e.preventDefault();
    close();
  };
  const onKey = (e) => {
    if (e.key === 'Escape' && isOpen()) {
      close();
      btn.focus();
    }
  };
  const onOtherOpen = (e) => e.detail !== 'bg' && close();
  document.addEventListener('pointerdown', onDocDown, true);
  document.addEventListener('keydown', onKey);
  window.addEventListener('home-pop-open', onOtherOpen);
  pop.addEventListener('keydown', (e) => e.key !== 'Escape' && e.stopPropagation()); // 화살표가 회전판으로 새지 않게

  return () => {
    document.removeEventListener('pointerdown', onDocDown, true);
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('home-pop-open', onOtherOpen);
    btn.remove();
    pop.remove();
  };
}
