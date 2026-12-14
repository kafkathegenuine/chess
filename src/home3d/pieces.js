import { BufferGeometry, BufferAttribute } from 'three';
import manifest from '../assets/pieces/pieces.json';
import binUrl from '../assets/pieces/pieces.bin?url';
import { unpackPieceFile } from './piece-codec.js';

/** pieces.bin 안의 순서 */
export const PIECE_INDEX = { pawn: 0, knight: 1, bishop: 2, rook: 3, king: 4 };

// 풀어 둔 배열은 페이지에 한 번만 받는다(홈·설정·결과를 오갈 때 다시 받지 않게). 실패하면 다음에 다시 시도한다.
let unpacked = null;
function loadUnpacked() {
  unpacked ??= (async () => {
    const res = await fetch(binUrl);
    if (!res.ok) throw new Error(`기물 파일을 받지 못했어요 (${res.status})`);
    return unpackPieceFile(manifest, await res.arrayBuffer());
  })().catch((err) => {
    unpacked = null;
    throw err;
  });
  return unpacked;
}

/**
 * 3D 기물 모양을 불러온다. 순서는 PIECE_INDEX. 부를 때마다 새 BufferGeometry(부르는 쪽이 dispose).
 * 원본 법선을 그대로 쓴다(다시 계산하면 면이 각져 보인다).
 * @returns {Promise<BufferGeometry[]>}
 */
export async function loadPieceGeometries() {
  const pieces = await loadUnpacked();
  return pieces.map((p) => {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(p.positions, 3));
    geo.setAttribute('normal', new BufferAttribute(p.normals, 3));
    geo.setIndex(new BufferAttribute(p.indices, 1));
    geo.computeBoundingSphere();
    return geo;
  });
}
