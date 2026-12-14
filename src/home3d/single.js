import { WebGLRenderer, NeutralToneMapping, Scene, Mesh, PlaneGeometry, MeshBasicMaterial, PerspectiveCamera, Group } from 'three';
import { loadPieceGeometries, PIECE_INDEX } from './pieces.js';
import { studioEnvironment, pieceMaterial, shadowTexture } from './studio.js';

const GAP = 1.1; // 여러 기물을 나란히 둘 때 간격(월드 단위)

/**
 * 검은 유광 기물 하나(또는 몇 개 나란히)를 투명 캔버스에 그린다. 천천히 좌우로 고개를 돌린다.
 * 배경은 페이지가 칠한다(WebGL은 투명).
 * @param {HTMLElement} host 캔버스를 채울 상자(크기는 CSS로)
 * @param {{ pieces: Array<keyof typeof PIECE_INDEX>, face?: number, sway?: number }} opts
 * @returns {Promise<{ destroy(): void }>} WebGL이 없거나 불러오지 못하면 reject(만든 것은 치운다)
 */
export async function mountPiece(host, { pieces, face = 0.4, sway = 0.35 }) {
  const cleanups = [];
  let destroyed = false;
  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    while (cleanups.length) cleanups.pop()();
  };
  try {
    const renderer = new WebGLRenderer({ antialias: true, alpha: true });
    cleanups.push(() => {
      renderer.dispose();
      renderer.forceContextLoss();
    });
    renderer.toneMapping = NeutralToneMapping;
    renderer.setClearColor(0xffffff, 0);
    const canvas = renderer.domElement;
    canvas.className = 'piece3d';
    canvas.setAttribute('aria-hidden', 'true');
    host.append(canvas);
    cleanups.push(() => canvas.remove());

    const scene = new Scene();
    const envTarget = studioEnvironment(renderer);
    scene.environment = envTarget.texture;
    cleanups.push(() => envTarget.dispose());

    const n = pieces.length;
    const camera = new PerspectiveCamera(24, 1, 0.1, 100);
    const dist = 7.2 + (n - 1) * 2.2;
    camera.position.set(0, 2.1, dist);
    camera.lookAt(0, 0.85, 0);

    const mat = pieceMaterial();
    const shTex = shadowTexture();
    const shGeo = new PlaneGeometry(1.9, 1.9);
    const shMat = new MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false });
    const geos = await loadPieceGeometries();
    cleanups.push(() => {
      geos.forEach((g) => g.dispose());
      mat.dispose();
      shTex.dispose();
      shGeo.dispose();
      shMat.dispose();
    });
    if (destroyed) throw new Error('destroyed');

    const groups = pieces.map((name, i) => {
      const g = new Group();
      const sh = new Mesh(shGeo, shMat);
      sh.rotation.x = -Math.PI / 2;
      sh.position.y = 0.001;
      g.add(sh, new Mesh(geos[PIECE_INDEX[name]], mat));
      g.position.x = (i - (n - 1) / 2) * GAP;
      scene.add(g);
      return g;
    });

    function resize() {
      const r = host.getBoundingClientRect();
      const w = Math.max(1, Math.round(r.width));
      const h = Math.max(1, Math.round(r.height));
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setSize(w, h, false);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    cleanups.push(() => ro.disconnect());

    let raf = 0;
    const t0 = performance.now();
    const frame = () => {
      const t = (performance.now() - t0) / 1000;
      groups.forEach((g, i) => (g.rotation.y = face + Math.sin(t * 0.5 + i * 0.8) * sway));
      renderer.render(scene, camera);
      raf = requestAnimationFrame(frame);
    };
    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) raf = requestAnimationFrame(frame);
    };
    document.addEventListener('visibilitychange', onVisibility);
    cleanups.push(() => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
    });
    onVisibility();
    return { destroy };
  } catch (err) {
    destroy();
    throw err;
  }
}
