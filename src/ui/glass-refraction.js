/**
 * 홈 밖에서 쓰는 리퀴드 글라스: SVG 굴절 필터를 backdrop-filter로 건다(시안 B 방식).
 * 둥근 사각형 가장자리 띠에서 안쪽 화소를 끌어와 유리 테두리 너머가 볼록하게 휜다.
 * backdrop-filter의 url()은 크롬 계열만 그린다. 사파리 등은 url()이 든 값을 통째로 버리므로
 * 거기서는 아무것도 걸지 않고 CSS의 흐림 유리(.glass)가 그대로 보인다.
 * 홈은 WebGL 장면이 굴절을 맡으므로 홈에 있는 동안은 끈다(enabled=false).
 */
const OPTS = { scale: 60, edge: 22, blur: 1.5, chroma: 4, sat: 1.6 };

// 크롬 계열(userAgentData가 있는 브라우저)만 backdrop-filter: url()을 실제로 그린다
const SUPPORTED = typeof navigator !== 'undefined' && Boolean(navigator.userAgentData) && CSS.supports('backdrop-filter', 'url(#a) blur(1px)');
// 굴절을 못 그리는 브라우저는 CSS '맑은 유리'로(app.css의 html.glass-css)
if (typeof document !== 'undefined') document.documentElement.classList.toggle('glass-css', !SUPPORTED);

let defs = null;
let seq = 0;
function ensureDefs() {
  if (defs) return defs;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
  svg.append(defs);
  document.body.append(svg);
  return defs;
}

/** 굴절 지도: R·G가 x·y 변위(128이 0). 가장자리 띠 폭 edge 안에서만 안쪽으로 끌어온다 */
function refractionMap(w, h, radius, edge) {
  const dpr = 1;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * dpr));
  c.height = Math.max(1, Math.round(h * dpr));
  const g = c.getContext('2d');
  const img = g.createImageData(c.width, c.height);
  const r = Math.min(radius, w / 2, h / 2);
  const bx = w / 2 - r;
  const by = h / 2 - r;
  const sdf = (x, y) => {
    const qx = Math.abs(x) - bx;
    const qy = Math.abs(y) - by;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  };
  for (let j = 0; j < c.height; j++) {
    for (let i = 0; i < c.width; i++) {
      const x = (i + 0.5) / dpr - w / 2;
      const y = (j + 0.5) / dpr - h / 2;
      const d = -sdf(x, y);
      let dx = 0;
      let dy = 0;
      if (d > 0 && d < edge) {
        const e = 0.5;
        let nx = sdf(x + e, y) - sdf(x - e, y);
        let ny = sdf(x, y + e) - sdf(x, y - e);
        const len = Math.hypot(nx, ny) || 1;
        nx /= len;
        ny /= len;
        const t = 1 - d / edge;
        const k = t * t * (3 - 2 * t);
        dx = -nx * k;
        dy = -ny * k;
      }
      const p = (j * c.width + i) * 4;
      img.data[p] = 128 + dx * 127;
      img.data[p + 1] = 128 + dy * 127;
      img.data[p + 2] = 128;
      img.data[p + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL();
}

function filterMarkup(id, w, h, radius) {
  const map = refractionMap(w, h, radius, OPTS.edge);
  const s = OPTS.scale;
  const ch = OPTS.chroma;
  const disp = (name, scale) =>
    `<feDisplacementMap in="SourceGraphic" in2="map" scale="${scale}" xChannelSelector="R" yChannelSelector="G" result="${name}"/>`;
  // 색 번짐: R·G·B를 조금씩 다른 세기로 휘어 합친다
  const body = `${disp('dr', s + ch)}${disp('dg', s)}${disp('db', s - ch)}
    <feColorMatrix in="dr" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r"/>
    <feColorMatrix in="dg" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g"/>
    <feColorMatrix in="db" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b"/>
    <feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="b" mode="screen"/>`;
  return `<filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
    <feImage href="${map}" x="0" y="0" width="${w}" height="${h}" result="map" preserveAspectRatio="none"/>${body}</filter>`;
}

/**
 * 요소에 굴절 유리를 건다. 크기가 바뀌면 지도를 다시 만든다.
 * @param {HTMLElement} el
 * @returns {{ setEnabled(on: boolean): void, destroy(): void }}
 */
/**
 * 화면 폭 등 조건(media query)이 맞을 때만 리퀴드 글라스. 맞지 않으면 .glass도 떼어 평범한 상자로.
 * 예: 모바일에서만 혼자 떠 있는 카드(PC에서는 이미 유리 패널 안에 있다).
 */
export function refractGlassWhen(el, query) {
  const mq = matchMedia(query);
  const g = refractGlass(el);
  const sync = () => {
    el.classList.toggle('glass', mq.matches);
    g.setEnabled(mq.matches);
  };
  mq.addEventListener('change', sync);
  sync();
  return {
    destroy() {
      mq.removeEventListener('change', sync);
      g.destroy();
      el.classList.remove('glass');
    },
  };
}

/** 여러 요소에 한꺼번에 유리를 건다. destroy()로 모두 거둔다 */
export function refractGlassAll(els) {
  const list = [...els].filter(Boolean).map((el) => {
    el.classList.add('glass');
    return refractGlass(el);
  });
  return { destroy: () => list.forEach((g) => g.destroy()) };
}

export function refractGlass(el) {
  if (!SUPPORTED) return { setEnabled() {}, destroy() {} };
  const id = `lg-refract-${++seq}`;
  const holder = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  ensureDefs().append(holder);
  let enabled = true;
  let size = '';

  function apply() {
    if (!enabled) {
      el.style.removeProperty('backdrop-filter');
      return;
    }
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    if (!w || !h) return;
    const key = `${w}x${h}`;
    if (key !== size) {
      size = key;
      const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
      holder.innerHTML = filterMarkup(id, w, h, radius);
    }
    el.style.setProperty('backdrop-filter', `url(#${id}) blur(${OPTS.blur}px) saturate(${OPTS.sat})`);
  }
  const ro = new ResizeObserver(apply);
  ro.observe(el);
  apply();
  return {
    setEnabled(on) {
      enabled = on;
      apply();
    },
    destroy() {
      ro.disconnect();
      holder.remove();
      el.style.removeProperty('backdrop-filter');
    },
  };
}
