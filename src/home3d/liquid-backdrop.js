/*
 * 홈 리퀴드 글라스의 배경: 홈 배경 그림을 화면 크기 캔버스에 깔아 유리 장면(vendor/liquid-glass.js의 liveSource)에 넘긴다.
 */
import macUrl from '../assets/backgrounds/mac.webp?url';
import pastelUrl from '../assets/backgrounds/pastel-glass.webp?url';
import foldsUrl from '../assets/backgrounds/dark-folds.webp?url';
import warmUrl from '../assets/backgrounds/warm-light.webp?url';
import frierenNightUrl from '../assets/backgrounds/frieren-night.webp?url';
import forestPathUrl from '../assets/backgrounds/forest-path.webp?url';
import whiteCastleUrl from '../assets/backgrounds/white-castle.webp?url';
import cometNightUrl from '../assets/backgrounds/comet-night.webp?url';

/** 주소창이 모두 숨었을 때의 화면 높이(100lvh, px). 모르면 지금 높이 */
let lvhProbe = null;
export function largeViewportHeight() {
  if (!lvhProbe) {
    lvhProbe = document.createElement('div');
    lvhProbe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:100vh;height:100lvh;visibility:hidden;pointer-events:none';
    document.body.append(lvhProbe);
  }
  return lvhProbe.offsetHeight || innerHeight;
}

/** 그림(iw×ih)을 w×h를 꽉 채우게(넘치는 쪽은 가운데를 자르게) 놓을 자리. 크기를 모르면 null */
export function coverRect(iw, ih, w, h) {
  if (!iw || !ih) return null;
  const k = Math.max(w / iw, h / ih);
  return { x: (w - iw * k) / 2, y: (h - ih * k) / 2, w: iw * k, h: ih * k };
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
const IMAGES = {
  golden: macUrl,
  'pastel-glass': pastelUrl,
  folds: foldsUrl,
  warm: warmUrl,
  'frieren-night': frierenNightUrl,
  'forest-path': forestPathUrl,
  'white-castle': whiteCastleUrl,
  'comet-night': cometNightUrl,
};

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
 * 유리가 휘어 보일 배경 한 장. draw(bg)는 배경이 바뀌었거나 화면 크기가 바뀌었을 때만 새 캔버스를 돌려주고,
 * 그 밖에는 null(유리는 지난 그림을 그대로 쓴다). 3D 기물은 여기 넣지 않는다: 기물 층을 유리 장면 위에
 * 제 해상도로 그대로 보인다(예전엔 매 프레임 화면 전체를 합성해 넘겨서 폰에서 흐리고 끊겼다).
 * 기물은 네비게이션 바 뒤로 가지 않으므로 유리 너머에 기물이 없어도 티가 나지 않는다.
 */
export function createBackdrop({ scale = 1 } = {}) {
  const out = document.createElement('canvas');
  const g = out.getContext('2d');
  let last = null;
  let lastBox = 0;
  return function draw(bg) {
    if (!bg) return null; // 배경 그림이 아직이면 넘긴다(흰 바탕이 번쩍이지 않게)
    const w = Math.max(1, Math.round(innerWidth * scale));
    const h = Math.max(1, Math.round(innerHeight * scale));
    // 그림은 배경 층(#bg)과 같게: 화면 위에 붙인 '가장 큰 화면 높이' 상자에 꽉 채운다(주소창이 줄고 늘어도 그대로)
    const box = Math.max(h, Math.round(largeViewportHeight() * scale));
    if (bg === last && out.width === w && out.height === h && box === lastBox) return null;
    last = bg;
    lastBox = box;
    out.width = w;
    out.height = h;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    const r = coverRect(bg.naturalWidth || bg.width, bg.naturalHeight || bg.height, w, box);
    if (r) g.drawImage(bg, r.x, r.y, r.w, r.h);
    return out;
  };
}
