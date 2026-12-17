// 3D 홈 회전판 계산. DOM·three 없이 숫자만 다룬다.
export const PIECE_COUNT = 4;

const CENTER_SCALE = 1.15; // 가운데 기물 배율
const SIDE_SHRINK = 0.5; // 옆 기물은 가운데의 절반
const SPACING = 1.75; // 기물 사이 간격
const FAR_TIGHTEN = 0.6; // 한 칸 넘게 떨어지면 간격을 좁힘
const BACK = 1.6; // 옆 기물이 뒤로 물러나는 거리
const BLUR_MAX = 1.6; // 옆 기물 흐림(px)
const RUBBER = 0.3; // 양 끝을 넘을 때 버티는 정도
const FLICK = 0.6; // 손을 뗄 때 속도(px/ms)를 칸으로 바꾸는 비율
const EASE_BASE = 0.0008; // 1초에 남는 거리 비율

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** offset(소수 칸 위치)에 대한 index번 기물의 배치. */
export function layoutPiece(index, offset) {
  const d = index - offset;
  const ad = Math.min(Math.abs(d), 1);
  const k = ad * ad * (3 - 2 * ad);
  return {
    scale: (1 - SIDE_SHRINK * k) * CENTER_SCALE,
    x: Math.sign(d) * (ad * SPACING + Math.max(Math.abs(d) - 1, 0) * SPACING * FAR_TIGHTEN),
    z: -k * BACK,
    blur: k * BLUR_MAX,
    near: Math.max(0, 1 - Math.abs(d) * 2),
  };
}

/** 양 끝을 넘은 만큼을 줄여 고무줄처럼 버티게 한다. */
export function rubberBand(offset, count = PIECE_COUNT) {
  const last = count - 1;
  if (offset < 0) return offset * RUBBER;
  if (offset > last) return last + (offset - last) * RUBBER;
  return offset;
}

/** 손을 뗄 때 멈출 칸. velocity는 px/ms, 오른쪽으로 끌면 양수. 최대 한 칸만 더 간다. */
export function settleIndex(offset, velocity, count = PIECE_COUNT) {
  return Math.round(clamp(offset - clamp(velocity * FLICK, -1, 1), 0, count - 1));
}

/** 한 칸 넘기는 데 드는 손가락 거리(px). 폰은 화면 폭의 절반 가까이, 넓은 화면은 300px까지 */
export function slotPixels(width) {
  return clamp(width / 2.3, 150, 300);
}

const DRAG_FOLLOW = 20; // 끄는 동안 손가락을 뒤따르는 빠르기(클수록 바짝)

/** 끄는 동안 기물 위치: 손가락 위치(target)를 짧게 뒤따라 손떨림·터치 튐을 덜어 낸다. dt는 초 */
export function followDrag(current, target, dt) {
  return current + (target - current) * (1 - Math.exp(-dt * DRAG_FOLLOW));
}

/** 손을 뗄 때 쓸 속도(px/ms): 마지막 한 번만 보면 튀므로 최근 움직임을 섞는다 */
export function smoothVelocity(prev, instant) {
  return prev * 0.6 + instant * 0.4;
}

/** 튕김 없이 무겁게 감속하는 보간. dt는 초. */
export function approach(current, target, dt) {
  return current + (target - current) * (1 - EASE_BASE ** dt);
}

/**
 * 회전판 키: ←→로 옮기고 Enter로 누른다. 꾹 누른 Enter(repeat)는 무시한다.
 * 그러지 않으면 0.35초 뒤 뜨는 확인 창의 OK까지 반복된 Enter가 눌러 버린다.
 * @returns {'left' | 'right' | 'press' | null}
 */
export function keyAction(e) {
  if (e.altKey || e.ctrlKey || e.metaKey) return null;
  if (e.key === 'ArrowLeft') return 'left';
  if (e.key === 'ArrowRight') return 'right';
  if (e.key === 'Enter' && !e.repeat) return 'press';
  return null;
}

/**
 * 기물이 차지하는 화면 영역. NDC 점들(x·y는 -1~1, y는 위가 +1)을 위-왼쪽 기준 픽셀 상자로 바꾸고
 * 사방에 pad를 더한 뒤 캔버스 안으로 자른다. 화면 밖이면 null.
 * @param {Array<{ x: number, y: number }>} points
 * @returns {{ x: number, y: number, w: number, h: number } | null}
 */
export function pixelRect(points, width, height, pad) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of points) {
    const px = ((p.x + 1) / 2) * width;
    const py = ((1 - p.y) / 2) * height;
    x0 = Math.min(x0, px);
    x1 = Math.max(x1, px);
    y0 = Math.min(y0, py);
    y1 = Math.max(y1, py);
  }
  const left = Math.max(0, Math.floor(x0 - pad));
  const top = Math.max(0, Math.floor(y0 - pad));
  const right = Math.min(width, Math.ceil(x1 + pad));
  const bottom = Math.min(height, Math.ceil(y1 + pad));
  if (right <= left || bottom <= top) return null;
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/** CSS 흐림. 0.05px 단위로 맞춰서, 눈에 안 보이는 변화로 브라우저가 흐림을 다시 계산하지 않게 한다. */
export function blurFilter(px) {
  const q = Math.round(px * 20) / 20;
  return q < 0.05 ? 'none' : `blur(${q.toFixed(2)}px)`;
}

/** 기물 아래 이름의 모양: 옆으로 갈수록 기물처럼 작고 흐리고 옅게(글자는 읽히게 기물보다 덜 준다). */
export function labelLook(layout) {
  const k = layout.blur / BLUR_MAX; // 0 가운데 ~ 1 옆
  return { scale: 1 - 0.25 * k, blur: layout.blur, opacity: 1 - 0.45 * k };
}
