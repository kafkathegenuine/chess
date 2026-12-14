import { BufferGeometry, BufferAttribute } from 'three';
import manifest from '../assets/pieces/pieces.json';
import binUrl from '../assets/pieces/pieces.bin?url';
import { unpackPieceFile } from './piece-codec.js';

/**
 * 3D 홈 기물 모양을 불러온다. 순서는 pawn, knight, bishop, rook.
 * 원본 법선을 그대로 쓴다(다시 계산하면 면이 각져 보인다).
 * @returns {Promise<BufferGeometry[]>}
 */
export async function loadPieceGeometries() {
  const res = await fetch(binUrl);
  if (!res.ok) throw new Error(`기물 파일을 받지 못했어요 (${res.status})`);
  const pieces = await unpackPieceFile(manifest, await res.arrayBuffer());
  return pieces.map((p) => {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(p.positions, 3));
    geo.setAttribute('normal', new BufferAttribute(p.normals, 3));
    geo.setIndex(new BufferAttribute(p.indices, 1));
    geo.computeBoundingSphere();
    return geo;
  });
}
