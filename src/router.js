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

export function navigate(hash) {
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = hash;
}

export function startRouter(container, routes, notFound) {
  let unmount = null;
  const render = () => {
    if (unmount) unmount();
    unmount = null;
    container.replaceChildren();
    const m = matchRoute(routes, location.hash);
    const screen = m ? m.screen : notFound;
    unmount = screen.mount(container, m ? m.params : {}) ?? null;
    window.scrollTo(0, 0);
  };
  window.addEventListener('hashchange', render);
  render();
}
