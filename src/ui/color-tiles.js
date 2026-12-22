/**
 * 내 색 고르기 막대(.color-split): 왼쪽 절반은 백, 오른쪽 절반은 흑, 가운데 동그라미는 무작위.
 * 글자 대신 기물 그림(보드와 같은 기물 세트).
 * 봇·코치 준비 화면과 온라인 방이 같이 쓴다. radioGroup의 선택지 모양 { value, label, html }.
 */
const queen = (c) => `<span class="cg-wrap queen-ico" aria-hidden="true"><piece class="queen ${c}"></piece></span>`;

export const COLOR_TILES = [
  { value: 'white', label: '백', html: queen('white') },
  { value: 'black', label: '흑', html: queen('black') },
  { value: 'random', label: '무작위', html: '<span aria-hidden="true">?</span>' },
];
