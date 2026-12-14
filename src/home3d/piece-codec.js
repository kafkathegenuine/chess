// 3D 기물 모양을 작은 바이너리로 담고 푸는 코덱. node(추출 스크립트)와 브라우저 공용.
// 위치: 모든 기물을 아우르는 bbox 기준 Int16 양자화. 법선: Int8. 인덱스: 정점 65535개 이하면 Uint16.
// 인덱스는 "지금까지 나온 최댓값"과의 차이로 바꾸고 바이트를 자리별로 모아 둔다(gzip이 잘 줄이게).
// 각 덩어리는 4바이트 경계에 맞춘다.

const align4 = (n) => (n + 3) & ~3;
const Q = 65535;

// 인덱스 → 최댓값 대비 차이(모듈러), 바이트 평면으로 섞기
function packIndices(indices, size) {
  const mod = size === 4 ? 2 ** 32 : 65536;
  const bytes = new Uint8Array(indices.length * size);
  const n = indices.length;
  let hw = 0;
  for (let i = 0; i < n; i++) {
    const d = (indices[i] - hw + mod) % mod;
    if (indices[i] > hw) hw = indices[i];
    for (let b = 0; b < size; b++) bytes[b * n + i] = Math.floor(d / 256 ** b) & 255;
  }
  return bytes;
}
function unpackIndices(bytes, count, size) {
  const mod = size === 4 ? 2 ** 32 : 65536;
  const out = new (size === 4 ? Uint32Array : Uint16Array)(count);
  let hw = 0;
  for (let i = 0; i < count; i++) {
    let d = 0;
    for (let b = 0; b < size; b++) d += bytes[b * count + i] * 256 ** b;
    const v = (hw + d) % mod;
    out[i] = v;
    if (v > hw) hw = v;
  }
  return out;
}

function bounds(pieces) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const p of pieces) {
    for (let i = 0; i < p.positions.length; i++) {
      const a = i % 3;
      if (p.positions[i] < min[a]) min[a] = p.positions[i];
      if (p.positions[i] > max[a]) max[a] = p.positions[i];
    }
  }
  const scale = min.map((m, a) => (max[a] - m || 1) / Q);
  return { min, scale };
}

export function encodePieces(pieces) {
  const { min, scale } = bounds(pieces);
  const entries = [];
  let offset = 0;
  for (const p of pieces) {
    const count = p.positions.length / 3;
    const wide = count > 65535;
    const posBytes = count * 3 * 2;
    const nrmBytes = count * 3;
    const idxBytes = p.indices.length * (wide ? 4 : 2);
    const e = {
      name: p.name,
      vertexCount: count,
      indexCount: p.indices.length,
      indexType: wide ? 'u32' : 'u16',
      positionOffset: offset,
      normalOffset: (offset = align4(offset + posBytes)),
      indexOffset: (offset = align4(offset + nrmBytes)),
    };
    offset = align4(offset + idxBytes);
    entries.push(e);
  }

  const buffer = new ArrayBuffer(offset);
  pieces.forEach((p, n) => {
    const e = entries[n];
    const pos = new Int16Array(buffer, e.positionOffset, e.vertexCount * 3);
    for (let i = 0; i < pos.length; i++) {
      const a = i % 3;
      pos[i] = Math.round((p.positions[i] - min[a]) / scale[a]) - 32768;
    }
    const nrm = new Int8Array(buffer, e.normalOffset, e.vertexCount * 3);
    for (let i = 0; i < nrm.length; i++) nrm[i] = Math.round(Math.max(-1, Math.min(1, p.normals[i])) * 127);
    const size = e.indexType === 'u32' ? 4 : 2;
    new Uint8Array(buffer, e.indexOffset, e.indexCount * size).set(packIndices(p.indices, size));
  });

  return { manifest: { version: 2, min, scale, pieces: entries }, buffer };
}

export function decodePieces(manifest, buffer) {
  const { min, scale } = manifest;
  return manifest.pieces.map((e) => {
    const q = new Int16Array(buffer, e.positionOffset, e.vertexCount * 3);
    const positions = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) {
      const a = i % 3;
      positions[i] = (q[i] + 32768) * scale[a] + min[a];
    }
    const qn = new Int8Array(buffer, e.normalOffset, e.vertexCount * 3);
    const normals = new Float32Array(qn.length);
    for (let i = 0; i < qn.length; i++) normals[i] = qn[i] / 127;
    const size = e.indexType === 'u32' ? 4 : 2;
    const indices = unpackIndices(new Uint8Array(buffer, e.indexOffset, e.indexCount * size), e.indexCount, size);
    return { name: e.name, positions, normals, indices };
  });
}

/**
 * pieces.bin(build-pieces.js가 gzip으로 씀)을 풀어 decodePieces 한다. gzip이 아니면 그대로 읽는다.
 * 브라우저와 node 18+ 모두 DecompressionStream이 있다.
 * @param {object} manifest
 * @param {ArrayBuffer} file
 */
export async function unpackPieceFile(manifest, file) {
  const head = new Uint8Array(file, 0, 2);
  let buffer = file;
  if (head[0] === 0x1f && head[1] === 0x8b) {
    const stream = new Blob([file]).stream().pipeThrough(new DecompressionStream('gzip'));
    buffer = await new Response(stream).arrayBuffer();
  }
  return decodePieces(manifest, buffer);
}
