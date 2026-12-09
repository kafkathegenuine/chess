const SHOW_MS = 2200;
const LEAVE_MS = 500; // app.css의 flash-out 길이와 맞춘다

/**
 * 보드 위에 결과를 잠깐 띄웠다가 사라지게 한다. 보드 조작은 막지 않는다.
 * @param {HTMLElement} host position: relative인 보드 영역
 * @param {{ title: string, subtitle: string }} text
 */
export function flashResult(host, { title, subtitle }) {
  host.querySelector('.result-flash')?.remove();
  const el = document.createElement('div');
  el.className = 'result-flash';
  el.setAttribute('role', 'status');
  const t = document.createElement('strong');
  t.textContent = title;
  const s = document.createElement('span');
  s.textContent = subtitle;
  el.append(t, s);
  host.append(el);
  let removeTimer = null;
  const timer = setTimeout(() => {
    el.classList.add('leaving');
    el.addEventListener('animationend', () => el.remove(), { once: true });
    // 애니메이션이 멈춰 있어도(백그라운드 탭 등) 반드시 사라지게
    removeTimer = setTimeout(() => el.remove(), LEAVE_MS + 100);
  }, SHOW_MS);
  return () => {
    clearTimeout(timer);
    clearTimeout(removeTimer);
    el.remove();
  };
}
