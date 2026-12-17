import {
  WebGLRenderer, NeutralToneMapping, Scene, Mesh, PlaneGeometry, MeshBasicMaterial,
  PerspectiveCamera, Group, Raycaster, Vector2, Vector3, Box3, Clock,
} from 'three';
import { loadPieceGeometries } from './pieces.js';
import { studioEnvironment, pieceMaterial, shadowTexture } from './studio.js';
import { PIECE_COUNT, layoutPiece, rubberBand, settleIndex, approach, keyAction, pixelRect, blurFilter, labelLook, slotPixels, followDrag, smoothVelocity } from './carousel.js';

/*
 * 3D 기물 회전판 (확정 시안 v12).
 * - 배경은 페이지(CSS #fff)가 칠한다. WebGL은 투명하게 그려서 톤 보정이 배경에 닿지 않는다.
 * - 기물마다 2D 캔버스 한 장: 공유 렌더러로 그 기물만 그려 옮기고, 옆 기물 캔버스에만 CSS blur를 건다
 *   (그리기·옮기기는 그 기물이 차지하는 영역만. 흐림·쌓는 순서는 바뀔 때만 건드린다)
 *   (후처리 심도 효과는 픽셀이 깨져 보이고 배경을 회색으로 만들었다).
 * - 맨 위의 투명한 WebGL 캔버스가 끌기·누르기를 받는다.
 * - 폰(터치 화면)은 가볍게: 기물 층을 따로 두지 않고 WebGL 캔버스 하나에 네 기물을 한 번에 그려 그대로 보인다
 *   (옆 기물 흐림은 빠진다). 기물마다 그려서 2D 캔버스로 옮기고 화면 크기 흐림을 매 프레임 다시 거는 일이 폰에선 끊겼다.
 */

const FACE = [0.4, Math.PI + 0.45, 0.4, 0.15]; // 폰, 나이트, 비숍, 룩이 바라보는 방향
const SWAY = 0.45; // 가운데 기물이 고개를 돌리는 폭(rad)
const PRESS_TIME = 0.35; // 누를 때 들렸다 내려앉는 시간(초)
const PRESS_LIFT = 0.1;
const FOV = 26;
const MIN_HALF_WIDTH = 2.4; // 좁은 화면에서도 옆 기물이 보이게 지키는 가로 반폭(월드 단위)
const CAM_DIST = 10.5;
const TAP_PX = 5; // 이보다 덜 움직이면 누름으로 본다
const FLICK_STALE_MS = 90; // 손을 떼기 전 이만큼 멈춰 있었으면 튕기지 않은 것으로 본다

/**
 * @param {HTMLElement} host 회전판을 채울 상자(position·isolation은 부르는 쪽이 정한다)
 * @param {{ index: number, onChange(index: number): void, onActivate(index: number): void,
 *   onFrame?(spots: Array<{ x: number, y: number, scale: number, blur: number, opacity: number }>): void }} opts
 *   onFrame: 매 프레임 기물마다 받침 앞 바닥의 화면 위치(host 기준 CSS 픽셀)와 이름 모양(labelLook). 이름을 기물에 붙여 움직일 때 쓴다
 * @returns {Promise<{ select(index: number): void, press(): void, destroy(): void }>}
 *   기물을 다 불러온 뒤 resolve. WebGL이 없거나 불러오지 못하면 reject(만든 것은 모두 치운다).
 */
export async function mountCarousel(host, { index = 1, onChange = () => {}, onActivate = () => {}, onFrame = null } = {}) {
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
    const direct = matchMedia('(pointer: coarse)').matches; // 폰: 한 캔버스에 바로 그린다(맨 위 주석)
    const input = renderer.domElement;
    input.className = 'c3d-input';
    input.style.cssText = `position:absolute;inset:0;width:100%;height:100%;opacity:${direct ? 1 : 0};touch-action:none;z-index:0`;
    input.setAttribute('aria-hidden', 'true');
    host.append(input);
    cleanups.push(() => input.remove());

    const layers = Array.from({ length: direct ? 0 : PIECE_COUNT }, () => {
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
    let envTarget = studioEnvironment(renderer);
    scene.environment = envTarget.texture;
    cleanups.push(() => envTarget.dispose());

    const camera = new PerspectiveCamera(FOV, 1, 0.1, 100);
    camera.position.set(0, 2.3, CAM_DIST);
    camera.lookAt(0, 0.8, 0);

    const mat = pieceMaterial();
    const shTex = shadowTexture();
    const shGeo = new PlaneGeometry(1.9, 1.9);
    const shMats = [];
    cleanups.push(() => {
      mat.dispose();
      shTex.dispose();
      shGeo.dispose();
      shMats.forEach((m) => m.dispose());
    });

    const geos = (await loadPieceGeometries()).slice(0, PIECE_COUNT);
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
      // 기물 층 방식은 기물이 차지한 영역만 그려 3배까지, 폰의 한 캔버스 방식은 화면 전체를 그리므로 2배까지
      dpr = Math.min(window.devicePixelRatio || 1, direct ? 2 : 3);
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      const aspect = width / height;
      camera.aspect = aspect;
      // 좁은 화면: 가로로 옆 기물까지 보이게 화각을 넓힌다
      const needHalf = Math.atan(MIN_HALF_WIDTH / CAM_DIST) * 2; // 가로 화각
      const vNeed = (2 * Math.atan(Math.tan(needHalf / 2) / aspect) * 180) / Math.PI;
      camera.fov = Math.max(FOV, vNeed);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      for (const c of layers) {
        c.width = Math.round(width * dpr);
        c.height = Math.round(height * dpr);
      }
      // 캔버스 크기를 바꾸면 내용이 지워진다: 칠한 영역 기록도 비운다
      drawn.forEach((d) => (d.rect = null));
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
        p.userData.look = labelLook(l);
      });
      const c = center();
      if (c !== shown) {
        shown = c;
        onChange(c);
      }
    }

    // 기물마다 지난번에 칠한 영역·흐림·쌓는 순서. 바뀐 것만 다시 한다
    const drawn = layers.map(() => ({ rect: null, filter: '', z: '' }));
    const box = new Box3();
    const corner = new Vector3();
    const cornersNdc = Array.from({ length: 8 }, () => ({ x: 0, y: 0 }));

    /** 기물(그림자 포함)이 화면에서 차지하는 영역(캔버스 픽셀, 위-왼쪽 기준). 화면 밖이면 null */
    function pieceRect(p) {
      box.setFromObject(p);
      for (let k = 0; k < 8; k++) {
        corner.set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z);
        corner.project(camera);
        cornersNdc[k].x = corner.x;
        cornersNdc[k].y = corner.y;
      }
      return pixelRect(cornersNdc, width * dpr, height * dpr, 2 * dpr + 2);
    }

    function draw() {
      if (direct) {
        renderer.render(scene, camera);
        return;
      }
      const H = height * dpr;
      renderer.setScissorTest(true);
      pieces.forEach((p, i) => {
        const c = layers[i];
        const ctx = c.getContext('2d');
        const before = drawn[i].rect;
        const r = pieceRect(p);
        if (before) ctx.clearRect(before.x, before.y, before.w, before.h);
        drawn[i].rect = r;
        if (r) {
          pieces.forEach((q) => {
            q.visible = q === p;
          });
          // setScissor는 CSS 픽셀, 아래-왼쪽 기준. 한 칸 넉넉히 잡아 옮길 영역을 다 덮는다
          const x = Math.max(0, r.x / dpr - 1);
          const y = Math.max(0, (H - r.y - r.h) / dpr - 1);
          renderer.setScissor(x, y, r.w / dpr + 2, r.h / dpr + 2);
          renderer.render(scene, camera);
          ctx.clearRect(r.x, r.y, r.w, r.h);
          ctx.drawImage(input, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
        }
        const f = blurFilter(p.userData.blur);
        if (f !== drawn[i].filter) {
          c.style.filter = f;
          drawn[i].filter = f;
        }
      });
      renderer.setScissorTest(false);
      // 가운데(덜 흐린) 기물이 위로 오게. 모두 음수라 홈의 글자·버튼 아래에 있다
      pieces
        .map((p, i) => ({ i, b: p.userData.blur }))
        .sort((a, b) => b.b - a.b)
        .forEach(({ i }, n) => {
          const z = String(n - 10);
          if (z !== drawn[i].z) {
            layers[i].style.zIndex = z;
            drawn[i].z = z;
          }
        });
      pieces.forEach((q) => {
        q.visible = true;
      });
    }

    // ---------- 입력 ----------
    const ray = new Raycaster();
    const ndc = new Vector2();
    const pxPerSlot = () => slotPixels(width);

    const onDown = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      target = offset; // 움직이던 중에 잡으면 그 자리에서 멈춘다
      drag = { x: e.clientX, start: offset, moved: 0, lastX: e.clientX, lastT: performance.now(), v: 0 };
      input.setPointerCapture?.(e.pointerId);
      input.classList.add('dragging');
    };
    const onMove = (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      drag.moved = Math.max(drag.moved, Math.abs(dx));
      target = rubberBand(drag.start - dx / pxPerSlot()); // 위치는 frame()에서 짧게 뒤따른다
      const now = performance.now();
      drag.v = smoothVelocity(drag.v, (e.clientX - drag.lastX) / Math.max(now - drag.lastT, 1));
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
        // 손가락이 있던 자리 기준(그려진 위치는 살짝 뒤따른다). 멈췄다 뗀 손이면 튕김 없이 가까운 칸으로
        const still = performance.now() - d.lastT > FLICK_STALE_MS;
        target = settleIndex(target, still ? 0 : d.v);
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
      offset = drag ? followDrag(offset, target, dt) : approach(offset, target, dt);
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
      if (onFrame) onFrame(spots());
      raf = requestAnimationFrame(frame);
    }

    // 이름표 자리: 가로는 받침 가운데, 세로는 받침 앞 바닥(그림자 앞 가장자리).
    // 가로까지 앞 가장자리로 잡으면 원근 때문에 옆 기물의 이름이 바깥으로 밀려 보인다
    const spotList = pieces.map(() => ({ x: 0, y: 0, scale: 1, blur: 0, opacity: 1 }));
    const ground = new Vector3();
    function spots() {
      pieces.forEach((p, i) => {
        const s = spotList[i];
        ground.set(p.position.x, 0, p.position.z).project(camera);
        s.x = ((ground.x + 1) / 2) * width;
        ground.set(p.position.x, 0, p.position.z + 0.95 * p.scale.x).project(camera);
        s.y = ((1 - ground.y) / 2) * height;
        Object.assign(s, p.userData.look);
      });
      return spotList;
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
      /** 유광 표면에 비칠 배경을 바꾼다(image 없으면 원래 스튜디오). 바꿀 때 한 번만 반사 그림을 다시 굽는다 */
      setReflection(opts) {
        if (destroyed) return;
        const next = studioEnvironment(renderer, opts);
        scene.environment = next.texture;
        envTarget.dispose();
        envTarget = next;
      },
      destroy,
    };
  } catch (err) {
    destroy();
    throw err;
  }
}
