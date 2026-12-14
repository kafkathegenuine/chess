import { describe, it, expect } from 'vitest';
import { gzipSync } from "node:zlib";
import { encodePieces, decodePieces } from '../../src/home3d/piece-codec.js';

const tri = (name, s) => ({
  name,
  positions: new Float32Array([0, 0, 0, s, 0, 0, 0, s * 2, -0.5]),
  normals: new Float32Array([0, 0, 1, 0, 0, 1, 0.6, 0, 0.8]),
  indices: new Uint32Array([0, 1, 2]),
});

describe('piece codec', () => {
  it('round-trips names, indices and geometry within quantization error', () => {
    const src = [tri('pawn', 1), tri('knight', 1.8)];
    const { manifest, buffer } = encodePieces(src);
    const out = decodePieces(JSON.parse(JSON.stringify(manifest)), buffer);
    expect(out.map((p) => p.name)).toEqual(['pawn', 'knight']);
    expect([...out[1].indices]).toEqual([0, 1, 2]);
    out[1].positions.forEach((v, i) => expect(v).toBeCloseTo(src[1].positions[i], 3));
    out[1].normals.forEach((v, i) => expect(v).toBeCloseTo(src[1].normals[i], 1));
  });
  it('round-trips indices that jump backwards and past 65535 vertices', () => {
    const order = [5, 0, 3, 2, 1, 4, 4, 0, 5];
    const small = { name: 'pawn', positions: new Float32Array(18), normals: new Float32Array(18), indices: new Uint32Array(order) };
    const n = 70000;
    const wideIdx = new Uint32Array([0, 69999, 1, 69998, 2, 3]);
    const wide = { name: 'bishop', positions: new Float32Array(n * 3), normals: new Float32Array(n * 3), indices: wideIdx };
    const { manifest, buffer } = encodePieces([small, wide]);
    const [a, b] = decodePieces(manifest, buffer);
    expect([...a.indices]).toEqual(order);
    expect(b.indices).toBeInstanceOf(Uint32Array);
    expect([...b.indices]).toEqual([...wideIdx]);
  });
  it('is much smaller than raw float data for big meshes', () => {
    const n = 30000;
    const big = { name: 'rook', positions: new Float32Array(n * 3).map(Math.random), normals: new Float32Array(n * 3), indices: new Uint32Array(n).map((_, i) => i) };
    const { buffer } = encodePieces([big]);
    expect(buffer.byteLength).toBeLessThan(n * 3 * 4 * 2 * 0.6);
  });
  it("stores mesh-ordered indices so that they gzip to almost nothing", () => {
    const n = 30000;
    const indices = new Uint32Array((n - 2) * 3);
    for (let i = 0; i < n - 2; i++) indices.set([i, i + 1, i + 2], i * 3);
    const mesh = { name: "rook", positions: new Float32Array(n * 3), normals: new Float32Array(n * 3), indices };
    const { buffer } = encodePieces([mesh]);
    expect(gzipSync(new Uint8Array(buffer), { level: 9 }).length).toBeLessThan(3000);
  });
});

describe('unpackPieceFile', () => {
  it('reads a gzipped file the way build-pieces writes it, and a plain one too', async () => {
    const { unpackPieceFile } = await import('../../src/home3d/piece-codec.js');
    const { manifest, buffer } = encodePieces([tri('pawn', 1), tri('knight', 1.8)]);
    const gz = gzipSync(new Uint8Array(buffer));
    const fromGz = await unpackPieceFile(manifest, gz.buffer.slice(gz.byteOffset, gz.byteOffset + gz.byteLength));
    const fromRaw = await unpackPieceFile(manifest, buffer);
    expect(fromGz.map((p) => p.name)).toEqual(['pawn', 'knight']);
    expect([...fromGz[1].positions]).toEqual([...fromRaw[1].positions]);
  });
});
