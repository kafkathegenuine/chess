/**
 * 해시 라우터. 화면 모듈은 { mount(container, params) → unmount() } 형태.
 */
export function matchRoute(routes, hash) {
  const path = !hash || hash === '#' ? '#/' : hash;
  const parts = path.split('/');
  for (const route of routes) {
    const pparts = route.pattern.split('/');
    if (pparts.length !== parts.length) continue;
    const params = {};
    let ok = true;
    for (let i = 0; i < pparts.length; i++) {
      if (pparts[i].startsWith(':')) {
        if (!parts[i]) { ok = false; break; }
        params[pparts[i].slice(1)] = decodeURIComponent(parts[i]);
      } else if (pparts[i] !== parts[i]) {
        ok = false;
        break;
      }
    }
    if (ok) return { screen: route.screen, params };
  }
  return null;
}

/** 옛 주소 → 새 주소. 대전 기록과 설정은 프로필 페이지로 모였다 */
export const REDIRECTS = { '#/settings': '#/profile', '#/history': '#/profile' };

export function resolveRedirect(hash) {
  return REDIRECTS[hash] ?? null;
}

export function navigate(hash) {
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = hash;
}

/**
 * 화면을 떠나기 전 확인(대전 중인 게임). 화면이 등록하고, 해제 함수를 돌려받는다.
 * guard()가 false를 돌려주면 이동하지 않는다.
 */
let leaveGuard = null;
let guarding = false;
export function setLeaveGuard(fn) {
  leaveGuard = fn;
  return () => {
    if (leaveGuard === fn) leaveGuard = null;
  };
}

/** 앱 안의 이동. 지금 화면이면 아무것도 하지 않는다 */
export async function go(hash) {
  if (location.hash === hash || guarding) return;
  if (leaveGuard) {
    guarding = true;
    try {
      if (!(await leaveGuard())) return;
    } finally {
      guarding = false;
    }
  }
  navigate(hash);
}

/**
 * @param {{ beforeMount?: (fromHash: string | null, toHash: string) => void }} [hooks]
 *   beforeMount: 새 화면을 그리기 직전(옛 화면은 이미 치웠다). 처음 그릴 때 fromHash는 null
 */
export function startRouter(container, routes, notFound, hooks = {}) {
  let unmount = null;
  let shown = null; // 지금 그려 둔 화면의 주소
  const render = () => {
    const to = resolveRedirect(location.hash);
    if (to) {
      location.replace(to); // 다시 hashchange가 와서 새 주소로 그린다
      return;
    }
    if (unmount) unmount();
    unmount = null;
    container.replaceChildren();
    const m = matchRoute(routes, location.hash);
    const screen = m ? m.screen : notFound;
    hooks.beforeMount?.(shown, location.hash);
    shown = location.hash;
    unmount = screen.mount(container, m ? m.params : {}) ?? null;
    window.scrollTo(0, 0);
  };
  window.addEventListener('hashchange', render);
  render();
}
