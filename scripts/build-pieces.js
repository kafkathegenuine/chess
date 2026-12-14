// 3D 홈 기물 모양 추출 스크립트. 개발할 때 한 번 돌린다: npm run build:pieces
//
// 원본: "A Beautiful Game" — Khronos Group glTF-Sample-Assets, Models/ABeautifulGame
//   https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/ABeautifulGame
// 라이선스: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)
// 저작자 표기는 src/assets/pieces/LICENSE.md 에 있다.
//
// 원본 glTF와 .bin(약 11MB)은 메모리에서만 쓰고 저장소에 넣지 않는다.
// 네 기물(폰·나이트·비숍·룩)의 위치와 법선, 인덱스만 뽑아 src/assets/pieces/ 에 쓴다.
// pieces.bin 은 encodePieces 결과를 gzip 한 것이다(앱이 DecompressionStream으로 푼다).

import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { encodePieces } from '../src/home3d/piece-codec.js';

const BASE = 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/ABeautifulGame/glTF/';
const OUT = fileURLToPath(new URL('../src/assets/pieces/', import.meta.url));
const PIECES = [
  { name: 'pawn', node: 'Pawn_Body_B1', extra: 1.35 },
  { name: 'knight', node: 'Knight_B1', extra: 1 },
  { name: 'bishop', node: 'Bishop_B1', extra: 1 },
  { name: 'rook', node: 'Castle_B1', extra: 1 },
  { name: 'king', node: 'King_B', extra: 1 },
];
const KNIGHT_HEIGHT = 1.8;

// ---- 4x4 행렬(열 우선, glTF와 같음) ----
const identity = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function multiply(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
function trs(node) {
  if (node.matrix) return node.matrix.slice();
  const [tx, ty, tz] = node.translation || [0, 0, 0];
  const [x, y, z, w] = node.rotation || [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale || [1, 1, 1];
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
}
const applyPoint = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
const applyDir = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z];

// ---- glTF accessor 읽기 ----
const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const TYPES = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
function readAccessor(gltf, bin, index) {
  const acc = gltf.accessors[index];
  const view = gltf.bufferViews[acc.bufferView];
  const Type = TYPES[acc.componentType];
  const n = COMPONENTS[acc.type];
  const start = (view.byteOffset || 0) + (acc.byteOffset || 0);
  const stride = view.byteStride || n * Type.BYTES_PER_ELEMENT;
  const out = new Float64Array(acc.count * n);
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const get = { 5121: 'getUint8', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[acc.componentType];
  for (let i = 0; i < acc.count; i++) for (let c = 0; c < n; c++) out[i * n + c] = dv[get](start + i * stride + c * Type.BYTES_PER_ELEMENT, true);
  return out;
}

function collect(gltf, bin, nodeIndex, parentMatrix, into) {
  const node = gltf.nodes[nodeIndex];
  const m = multiply(parentMatrix, trs(node));
  if (node.mesh !== undefined) {
    for (const prim of gltf.meshes[node.mesh].primitives) {
      const pos = readAccessor(gltf, bin, prim.attributes.POSITION);
      const nrm = readAccessor(gltf, bin, prim.attributes.NORMAL);
      const idx = readAccessor(gltf, bin, prim.indices);
      const base = into.positions.length / 3;
      for (let i = 0; i < pos.length; i += 3) {
        into.positions.push(...applyPoint(m, pos[i], pos[i + 1], pos[i + 2]));
        const [x, y, z] = applyDir(m, nrm[i], nrm[i + 1], nrm[i + 2]);
        const len = Math.hypot(x, y, z) || 1;
        into.normals.push(x / len, y / len, z / len);
      }
      for (const i of idx) into.indices.push(base + i);
    }
  }
  for (const c of node.children || []) collect(gltf, bin, c, m, into);
}

// 받침 바닥 가운데를 원점으로: 맨 아래 5% 높이 정점들의 x·z 평균, 최소 y는 0.
function groundAtBase(p) {
  let minY = Infinity, maxY = -Infinity;
  for (let i = 1; i < p.positions.length; i += 3) { minY = Math.min(minY, p.positions[i]); maxY = Math.max(maxY, p.positions[i]); }
  const cut = minY + (maxY - minY) * 0.05;
  let sx = 0, sz = 0, n = 0;
  for (let i = 0; i < p.positions.length; i += 3) if (p.positions[i + 1] <= cut) { sx += p.positions[i]; sz += p.positions[i + 2]; n++; }
  const cx = sx / n, cz = sz / n;
  for (let i = 0; i < p.positions.length; i += 3) { p.positions[i] -= cx; p.positions[i + 1] -= minY; p.positions[i + 2] -= cz; }
  return maxY - minY;
}

async function main() {
  console.log('원본 받는 중…');
  const gltf = await (await fetch(BASE + 'ABeautifulGame.gltf')).json();
  const bin = new Uint8Array(await (await fetch(BASE + gltf.buffers[0].uri)).arrayBuffer());

  const pieces = PIECES.map((spec) => {
    const i = gltf.nodes.findIndex((n) => n.name === spec.node);
    if (i < 0) throw new Error(`노드 없음: ${spec.node}`);
    const p = { ...spec, positions: [], normals: [], indices: [] };
    collect(gltf, bin, i, identity(), p); // 모든 노드가 씬 루트라 조상 변환이 없다
    p.height = groundAtBase(p);
    return p;
  });

  const unit = KNIGHT_HEIGHT / pieces.find((p) => p.name === 'knight').height;
  const encoded = pieces.map((p) => {
    const s = unit * p.extra;
    for (let i = 0; i < p.positions.length; i++) p.positions[i] *= s;
    console.log(`${p.name.padEnd(6)} 정점 ${p.positions.length / 3}  삼각형 ${p.indices.length / 3}  키 ${(p.height * s).toFixed(3)}`);
    return { name: p.name, positions: new Float32Array(p.positions), normals: new Float32Array(p.normals), indices: new Uint32Array(p.indices) };
  });

  const { manifest, buffer } = encodePieces(encoded);
  await mkdir(OUT, { recursive: true });
  const packed = gzipSync(new Uint8Array(buffer), { level: 9 });
  await writeFile(OUT + 'pieces.bin', packed);
  await writeFile(OUT + 'pieces.json', JSON.stringify(manifest, null, 2) + '\n');
  console.log(`pieces.bin ${(packed.byteLength / 1024).toFixed(0)} KB (풀면 ${(buffer.byteLength / 1024).toFixed(0)} KB)`);
}

main().catch((e) => { console.error(e); process.exit(1); });
