import {
  WebGLRenderer, NeutralToneMapping, Scene, Color, Mesh, PlaneGeometry, MeshBasicMaterial, DoubleSide,
  PMREMGenerator, PerspectiveCamera, MeshPhysicalMaterial, CanvasTexture, Group, Raycaster, Vector2, Clock,
} from 'three';
import { loadPieceGeometries } from './pieces.js';
import { PIECE_COUNT, layoutPiece, rubberBand, settleIndex, approach, keyAction } from './carousel.js';

/*
 * 3D 기물 회전판 (확정 시안 v12).
 * - 배경은 페이지(CSS #fff)가 칠한다. WebGL은 투명하게 그려서 톤 보정이 배경에 닿지 않는다.
 * - 기물마다 2D 캔버스 한 장: 공유 렌더러로 그 기물만 그려 옮기고, 옆 기물 캔버스에만 CSS blur를 건다
 *   (후처리 심도 효과는 픽셀이 깨져 보이고 배경을 회색으로 만들었다).
 * - 맨 위의 투명한 WebGL 캔버스가 끌기·누르기를 받는다.
 */

const FACE = [0.4, Math.PI + 0.45, 0.4, 0.15]; // 폰, 나이트, 비숍, 룩이 바라보는 방향
const SWAY = 0.45; // 가운데 기물이 고개를 돌리는 폭(rad)
const PRESS_TIME = 0.35; // 누를 때 들렸다 내려앉는 시간(초)
const PRESS_LIFT = 0.1;
const FOV = 26;
const MIN_HALF_WIDTH = 2.4; // 좁은 화면에서도 옆 기물이 보이게 지키는 가로 반폭(월드 단위)
const CAM_DIST = 10.5;
const TAP_PX = 5; // 이보다 덜 움직이면 누름으로 본다

function studioEnvironment(renderer) {
  const env = new Scene();
  env.background = new Color(0x030303);
  const box = (w, h, pos, look, k) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ side: DoubleSide }));
    m.material.color.setScalar(k);
    m.position.set(...pos);
    m.lookAt(...look);
    env.add(m);
  };
  box(7, 7, [0, 9, 0], [0, 0, 0], 2.2); // 위
  box(1.4, 9, [-6, 3, 2], [0, 1, 0], 7); // 왼쪽 긴 띠
  box(1.0, 9, [6, 3, -1.5], [0, 1, 0], 4.5); // 오른쪽 띠
  box(10, 1.2, [0, 1.2, 9], [0, 1, 0], 1.2); // 앞쪽 낮은 판
  box(40, 40, [0, -0.05, 0], [0, 10, 0], 0.9); // 흰 바닥
  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(env, 0.015);
  pmrem.dispose();
  env.traverse((o) => {
    if (o.isMesh) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
  return target;
}

function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, 'rgba(0,0,0,0.42)');
  r.addColorStop(0.32, 'rgba(0,0,0,0.26)');
  r.addColorStop(0.55, 'rgba(0,0,0,0.07)');
  r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 256, 256);
  return new CanvasTexture(c);
}

/**
 * @param {HTMLElement} host 회전판을 채울 상자(position·isolation은 부르는 쪽이 정한다)
 * @param {{ index: number, onChange(index: number): void, onActivate(index: number): void }} opts
 * @returns {Promise<{ select(index: number): void, press(): void, destroy(): void }>}
 *   기물을 다 불러온 뒤 resolve. WebGL이 없거나 불러오지 못하면 reject(만든 것은 모두 치운다).
 */
export async function mountCarousel(host, { index = 1, onChange = () => {}, onActivate = () => {} } = {}) {
  const cleanups = [];
  let destroyed = false;
  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    while (cleanups.length) {
      try {
        cleanups.pop()();
      } catch (err) {
        console.error(err);
      }
    }
  };

  try {
    // ---------- 렌더러와 캔버스 ----------
    const renderer = new WebGLRenderer({ antialias: true, alpha: true });
    cleanups.push(() => {
      renderer.dispose();
      renderer.forceContextLoss();
    });
    renderer.toneMapping = NeutralToneMapping;
    renderer.setClearColor(0xffffff, 0);
    const input = renderer.domElement;
    input.className = 'c3d-input';
    input.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;opacity:0;touch-action:none;z-index:0';
    input.setAttribute('aria-hidden', 'true');
    host.append(input);
    cleanups.push(() => input.remove());

    const layers = Array.from({ length: PIECE_COUNT }, () => {
      const c = document.createElement('canvas');
      c.className = 'c3d-layer';
      c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;will-change:filter';
      c.setAttribute('aria-hidden', 'true');
      host.prepend(c);
      return c;
    });
    cleanups.push(() => layers.forEach((c) => c.remove()));

    // ---------- 장면 ----------
    const scene = new Scene();
    const envTarget = studioEnvironment(renderer);
    scene.environment = envTarget.texture;
    cleanups.push(() => envTarget.dispose());

    const camera = new PerspectiveCamera(FOV, 1, 0.1, 100);
    camera.position.set(0, 2.3, CAM_DIST);
    camera.lookAt(0, 0.8, 0);

    const mat = new MeshPhysicalMaterial({
      color: 0x0a0a0b, roughness: 0.16, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, specularIntensity: 1,
    });
    const shTex = shadowTexture();
    const shGeo = new PlaneGeometry(1.9, 1.9);
    const shMats = [];
    cleanups.push(() => {
      mat.dispose();
      shTex.dispose();
      shGeo.dispose();
      shMats.forEach((m) => m.dispose());
    });

    const geos = await loadPieceGeometries();
    cleanups.push(() => geos.forEach((g) => g.dispose()));

    const pieces = geos.map((geo, i) => {
      const g = new Group();
      const mesh = new Mesh(geo, mat);
      mesh.userData.i = i;
      const shMat = new MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false });
      shMats.push(shMat);
      const sh = new Mesh(shGeo, shMat);
      sh.rotation.x = -Math.PI / 2;
      sh.position.y = 0.001;
      g.add(sh, mesh);
      g.userData = { mesh, sh, face: FACE[i] };
      scene.add(g);
      return g;
    });
    const meshes = pieces.map((p) => p.userData.mesh);

    // ---------- 크기 ----------
    let width = 1;
    let height = 1;
    let dpr = 1;
    function resize() {
      const r = host.getBoundingClientRect();
      width = Math.max(1, Math.round(r.width));
      height = Math.max(1, Math.round(r.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      const aspect = width / height;
      camera.aspect = aspect;
      // 좁은 화면: 가로로 옆 기물까지 보이게 화각을 넓힌다
      const needHalf = Math.atan(MIN_HALF_WIDTH / CAM_DIST) * 2; // 가로 화각
      const vNeed = (2 * Math.atan(Math.tan(needHalf / 2) / aspect) * 180) / Math.PI;
      camera.fov = Math.max(FOV, vNeed);
      camera.updateProjectionMatrix();
      for (const c of layers) {
        c.width = Math.round(width * dpr);
        c.height = Math.round(height * dpr);
      }
    }
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    window.addEventListener('resize', resize);
    cleanups.push(() => {
      ro.disconnect();
      window.removeEventListener('resize', resize);
    });

    // ---------- 상태 ----------
    let offset = Math.max(0, Math.min(PIECE_COUNT - 1, index));
    let target = offset;
    let t = 0;
    let shown = Math.round(offset);
    let drag = null;
    let pressed = null;
    let pressT = 0;
    let activateAfterPress = false;

    const center = () => Math.round(Math.min(PIECE_COUNT - 1, Math.max(0, offset)));

    function startPress(activate) {
      if (pressed) return;
      pressed = pieces[center()];
      pressT = 0;
      activateAfterPress = activate;
    }

    function layout() {
      pieces.forEach((p, i) => {
        const l = layoutPiece(i, offset);
        p.scale.setScalar(l.scale);
        p.position.x = l.x;
        p.position.z = l.z;
        p.userData.mesh.rotation.y = p.userData.face + Math.sin(t * 0.35) * SWAY * l.near;
        p.userData.blur = l.blur;
      });
      const c = center();
      if (c !== shown) {
        shown = c;
        onChange(c);
      }
    }

    function draw() {
      pieces.forEach((p, i) => {
        pieces.forEach((q) => {
          q.visible = q === p;
        });
        renderer.render(scene, camera);
        const c = layers[i];
        const ctx = c.getContext('2d');
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.drawImage(input, 0, 0);
        const b = p.userData.blur;
        c.style.filter = b < 0.03 ? 'none' : `blur(${b.toFixed(2)}px)`;
        c.dataset.depth = String(b);
      });
      // 가운데(덜 흐린) 기물이 위로 오게. 모두 음수라 홈의 글자·버튼 아래에 있다
      [...layers].sort((a, b) => b.dataset.depth - a.dataset.depth).forEach((c, n) => {
        c.style.zIndex = String(n - 10);
      });
      pieces.forEach((q) => {
        q.visible = true;
      });
    }

    // ---------- 입력 ----------
    const ray = new Raycaster();
    const ndc = new Vector2();
    const pxPerSlot = () => Math.min(width, 1400) / 5.2;

    const onDown = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      drag = { x: e.clientX, start: offset, moved: 0, lastX: e.clientX, lastT: performance.now(), v: 0 };
      input.setPointerCapture?.(e.pointerId);
      input.classList.add('dragging');
    };
    const onMove = (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      drag.moved = Math.max(drag.moved, Math.abs(dx));
      offset = target = rubberBand(drag.start - dx / pxPerSlot());
      const now = performance.now();
      drag.v = (e.clientX - drag.lastX) / Math.max(now - drag.lastT, 1);
      drag.lastX = e.clientX;
      drag.lastT = now;
    };
    const onUp = (e) => {
      input.classList.remove('dragging');
      if (!drag) return;
      const d = drag;
      drag = null;
      if (d.moved < TAP_PX) {
        const r = input.getBoundingClientRect();
        ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        const hit = ray.intersectObjects(meshes)[0];
        if (hit) {
          const i = hit.object.userData.i;
          if (i === center() && Math.abs(offset - i) < 0.2) startPress(true);
          else target = i;
        }
        // 빈 곳을 누르면 그 자리 가까운 칸으로 맞춘다
        if (!hit) target = center();
      } else {
        target = settleIndex(offset, d.v);
      }
    };
    const onCancel = () => {
      input.classList.remove('dragging');
      if (drag) target = center();
      drag = null;
    };
    const onKey = (e) => {
      const el = e.target;
      if (el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (e.defaultPrevented) return;
      if (document.querySelector('.modal-overlay')) return; // 확인 창이 떠 있으면 건드리지 않는다
      const action = keyAction(e);
      if (action === 'left') target = Math.max(0, Math.round(target) - 1);
      else if (action === 'right') target = Math.min(PIECE_COUNT - 1, Math.round(target) + 1);
      else if (action === 'press' && (el === document.body || el === host || host.contains(el))) startPress(true);
      else return;
      e.preventDefault();
    };
    input.addEventListener('pointerdown', onDown);
    input.addEventListener('pointermove', onMove);
    input.addEventListener('pointerup', onUp);
    input.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey);
    cleanups.push(() => {
      input.removeEventListener('pointerdown', onDown);
      input.removeEventListener('pointermove', onMove);
      input.removeEventListener('pointerup', onUp);
      input.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey);
    });

    // ---------- 그리기 ----------
    const clock = new Clock();
    let raf = 0;
    function frame() {
      raf = 0;
      if (destroyed || document.hidden) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      t += dt;
      if (!drag) offset = approach(offset, target, dt);
      layout();
      if (pressed) {
        pressT += dt;
        const k = Math.sin(Math.min(pressT / PRESS_TIME, 1) * Math.PI);
        pressed.userData.mesh.position.y = k * PRESS_LIFT;
        pressed.userData.sh.material.opacity = 1 - k * 0.35;
        if (pressT > PRESS_TIME) {
          pressed.userData.mesh.position.y = 0;
          pressed.userData.sh.material.opacity = 1;
          const i = pressed.userData.mesh.userData.i;
          pressed = null;
          if (activateAfterPress) onActivate(i);
        }
      }
      draw();
      raf = requestAnimationFrame(frame);
    }
    const onVisibility = () => {
      if (document.hidden) {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
      } else if (!raf && !destroyed) {
        clock.getDelta(); // 숨어 있던 시간만큼 튀지 않게
        raf = requestAnimationFrame(frame);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    cleanups.push(() => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    });

    resize();
    layout();
    draw();
    raf = requestAnimationFrame(frame);

    return {
      select(i) {
        target = Math.max(0, Math.min(PIECE_COUNT - 1, Math.round(i)));
      },
      press() {
        startPress(false);
      },
      destroy,
    };
  } catch (err) {
    destroy();
    throw err;
  }
}
