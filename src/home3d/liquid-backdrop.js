/*
 * 홈 리퀴드 글라스의 배경: 홈 배경 그림 위에 3D 기물 층을 그대로 겹쳐 한 장으로 만든다.
 * 이걸 매 프레임 유리 장면(vendor/liquid-glass.js의 liveSource)에 넘기면
 * 알약·팝업 너머로 배경뿐 아니라 기물까지 휘어 보인다. 원래 기물 층은 화면에서 숨긴다(home.js·app.css).
 */
import goldenUrl from '../assets/backgrounds/golden-dark.webp?url';
import pastelUrl from '../assets/backgrounds/pastel-glass.webp?url';
import foldsUrl from '../assets/backgrounds/dark-folds.webp?url';
import warmUrl from '../assets/backgrounds/warm-light.webp?url';

/** 그림(iw×ih)을 w×h를 꽉 채우게(넘치는 쪽은 가운데를 자르게) 놓을 자리. 크기를 모르면 null */
export function coverRect(iw, ih, w, h) {
  if (!iw || !ih) return null;
  const k = Math.max(w / iw, h / ih);
  return { x: (w - iw * k) / 2, y: (h - ih * k) / 2, w: iw * k, h: ih * k };
}

/** 기물 층의 CSS 흐림(화면 px)을 합성 배율 k에 맞춘다 */
export function scaleBlur(filter, k) {
  const m = /blur\(([\d.]+)px\)/.exec(filter || '');
  return m ? `blur(${Number(m[1]) * k}px)` : 'none';
}

// CSS로 그린 배경(app.css .home[data-bg])을 캔버스에 다시 그린다. 색과 자리는 CSS와 같게
function blob(g, w, h, x, y, rx, ry, color) {
  g.save();
  g.translate(x * w, y * h);
  g.scale(rx * w, ry * h);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  gr.addColorStop(0, color);
  gr.addColorStop(0.7, `${color}00`);
  g.fillStyle = gr;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
}
const PAINT = {
  fog(g, w, h) {
    const lin = g.createLinearGradient(0, 0, 0, h);
    lin.addColorStop(0, '#cfe0f2');
    lin.addColorStop(0.6, '#e9eef4');
    lin.addColorStop(1, '#d6dde6');
    g.fillStyle = lin;
    g.fillRect(0, 0, w, h);
    blob(g, w, h, 0.5, 0.35, 0.6, 0.5, '#ffffff');
  },
  white(g, w, h) {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
  },
};
const IMAGES = { golden: goldenUrl, 'pastel-glass': pastelUrl, folds: foldsUrl, warm: warmUrl };

const cache = new Map();
/** 홈 배경 id의 그림(캔버스나 이미지). 한 번 만들면 다시 쓴다 */
export function backgroundImage(id) {
  if (!cache.has(id)) {
    let p;
    if (IMAGES[id]) {
      const img = new Image();
      img.src = IMAGES[id];
      p = img.decode().then(() => img);
    } else {
      const c = document.createElement('canvas');
      c.width = 1920;
      c.height = 1200;
      (PAINT[id] ?? PAINT.white)(c.getContext('2d'), c.width, c.height);
      p = Promise.resolve(c);
    }
    cache.set(id, p);
  }
  return cache.get(id);
}

/**
 * 합성기. draw(bg)는 화면 크기의 캔버스에 bg를 깔고 stage 안의 기물 층(.c3d-layer)을
 * 겹침 순서(z-index)와 흐림 그대로 얹어 돌려준다.
 */
const PIECES_FADE_MS = 360;

export function createBackdrop(stage, { scale = 1 } = {}) {
  const out = document.createElement('canvas');
  const g = out.getContext('2d');
  let since = 0; // 기물 층이 처음 생긴 때: 그때부터 기물을 서서히 드러낸다(홈에 올 때 툭 튀어나오지 않게)
  return function draw(bg) {
    if (!bg) return null; // 배경 그림이 아직이면 이번 프레임은 넘긴다(흰 바탕이 번쩍이지 않게)
    const w = Math.max(1, Math.round(innerWidth * scale));
    const h = Math.max(1, Math.round(innerHeight * scale));
    if (out.width !== w || out.height !== h) {
      out.width = w;
      out.height = h;
    }
    g.filter = 'none';
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    const r = bg && coverRect(bg.naturalWidth || bg.width, bg.naturalHeight || bg.height, w, h);
    if (r) g.drawImage(bg, r.x, r.y, r.w, r.h);
    const layers = [...stage.querySelectorAll('canvas.c3d-layer')].sort((a, b) => Number(a.style.zIndex) - Number(b.style.zIndex));
    if (layers.length && !since) since = performance.now();
    g.globalAlpha = since ? Math.min(1, (performance.now() - since) / PIECES_FADE_MS) : 1;
    for (const c of layers) {
      g.filter = scaleBlur(c.style.filter, scale);
      g.drawImage(c, 0, 0, w, h);
    }
    g.globalAlpha = 1;
    g.filter = 'none';
    return out;
  };
}
