import { Scene, Color, Mesh, PlaneGeometry, MeshBasicMaterial, DoubleSide, PMREMGenerator, MeshPhysicalMaterial, CanvasTexture, EquirectangularReflectionMapping, SRGBColorSpace } from 'three';

/*
 * 3D 기물 공용 재료: 스튜디오 반사 환경, 검은 유광 재질, 바닥 그림자.
 * 홈 회전판(scene.js)과 기물 하나 그리기(single.js)가 같이 쓴다.
 */

/**
 * 어두운 방 + 흰 소프트박스. 끝나면 target.dispose()는 부르는 쪽이 한다.
 * image를 주면 방의 검은 벽 자리에 그 그림(홈 배경)을 strength만큼 비치게 둘러, 유광 표면에 배경색이 맺힌다.
 * 바닥도 배경의 평균색으로 물들인다: 검은 유광의 가장자리는 주로 지평선 근처(= 바닥)를 비추므로,
 * 바닥이 흰색 그대로면 배경을 둘러도 가장자리가 다 흰색으로 보인다.
 */
export function studioEnvironment(renderer, { image = null, strength = 0.5 } = {}) {
  const env = new Scene();
  let wall = null;
  let floor = new Color().setScalar(0.9); // 흰 바닥
  if (image) {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = '#030303';
    g.fillRect(0, 0, c.width, c.height);
    g.globalAlpha = strength;
    g.drawImage(image, 0, 0, c.width, c.height);
    g.globalAlpha = 1;
    floor = floor.lerp(averageColor(image), Math.min(1, strength * 1.6));
    wall = new CanvasTexture(c);
    wall.mapping = EquirectangularReflectionMapping;
    wall.colorSpace = SRGBColorSpace;
    env.background = wall;
  } else {
    env.background = new Color(0x030303);
  }
  const box = (w, h, pos, look, k) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ side: DoubleSide }));
    if (k.isColor) m.material.color.copy(k);
    else m.material.color.setScalar(k);
    m.position.set(...pos);
    m.lookAt(...look);
    env.add(m);
  };
  box(7, 7, [0, 9, 0], [0, 0, 0], 2.2); // 위
  box(1.4, 9, [-6, 3, 2], [0, 1, 0], 7); // 왼쪽 긴 띠
  box(1.0, 9, [6, 3, -1.5], [0, 1, 0], 4.5); // 오른쪽 띠
  box(10, 1.2, [0, 1.2, 9], [0, 1, 0], 1.2); // 앞쪽 낮은 판
  box(40, 40, [0, -0.05, 0], [0, 10, 0], floor); // 바닥(배경이 있으면 그 색)
  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(env, 0.015);
  pmrem.dispose();
  wall?.dispose();
  env.traverse((o) => {
    if (o.isMesh) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
  return target;
}

/** 그림의 평균색(선형 색공간). 1×1로 줄여 한 화소를 읽는다 */
function averageColor(image) {
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, 0, 1, 1);
  const [r, gr, b] = g.getImageData(0, 0, 1, 1).data;
  return new Color().setRGB(r / 255, gr / 255, b / 255, SRGBColorSpace);
}

export function shadowTexture() {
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

/** 검은 유광(홈 시안 v12 값) */
export function pieceMaterial() {
  return new MeshPhysicalMaterial({
    color: 0x0a0a0b, roughness: 0.16, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, specularIntensity: 1,
  });
}
