// 시안용 아바타: 배경 원 없이 그림만. 봇은 로봇, 코치는 그린 사람(실존 인물 아님).

const ROBOTS = {
  400: { body: '#b9c2bd', eyes: 'dot', antenna: 'ball', r: 12, ears: true },
  800: { body: '#8fb79c', eyes: 'round', antenna: 'ball', r: 8, ears: false },
  1200: { body: '#9aa7d4', eyes: 'visor', antenna: 'double', r: 14, ears: true },
  1600: { body: '#d39784', eyes: 'slit', antenna: 'bolt', r: 6, ears: true },
  2000: { body: '#b89bcc', eyes: 'round', antenna: 'double', r: 10, ears: false },
  2400: { body: '#dcc471', eyes: 'visor', antenna: 'crown', r: 6, ears: true },
};

const FACE = '#1c1f1e';
const GLOW = '#eaf6ee';

function robotSvg(elo) {
  const k = ROBOTS[elo] ?? ROBOTS[400];
  const antenna = {
    ball: `<path d="M32 13V6" stroke="${k.body}" stroke-width="2.4" stroke-linecap="round"/><circle cx="32" cy="5" r="3" fill="${k.body}"/>`,
    double: `<path d="M24 13l-3-7M40 13l3-7" stroke="${k.body}" stroke-width="2.4" stroke-linecap="round"/><circle cx="20.5" cy="5" r="2.6" fill="${k.body}"/><circle cx="43.5" cy="5" r="2.6" fill="${k.body}"/>`,
    bolt: `<path d="M33 2l-5 7h5l-3 5" stroke="${k.body}" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
    crown: `<path d="M22 13l-1-8 6 4 5-6 5 6 6-4-1 8z" fill="${k.body}"/>`,
  }[k.antenna];
  const eyes = {
    dot: `<circle cx="26" cy="29" r="2.6" fill="${GLOW}"/><circle cx="38" cy="29" r="2.6" fill="${GLOW}"/>`,
    round: `<circle cx="26" cy="29" r="4.2" fill="${GLOW}"/><circle cx="38" cy="29" r="4.2" fill="${GLOW}"/><circle cx="27" cy="29.5" r="1.8" fill="${FACE}"/><circle cx="39" cy="29.5" r="1.8" fill="${FACE}"/>`,
    visor: `<rect x="20" y="26" width="24" height="5.5" rx="2.75" fill="${GLOW}"/>`,
    slit: `<rect x="21.5" y="27.5" width="8" height="3" rx="1.5" fill="${GLOW}"/><rect x="34.5" y="27.5" width="8" height="3" rx="1.5" fill="${GLOW}"/>`,
  }[k.eyes];
  const ears = k.ears
    ? `<rect x="7" y="23" width="6" height="12" rx="2.5" fill="${k.body}"/><rect x="51" y="23" width="6" height="12" rx="2.5" fill="${k.body}"/>`
    : '';
  return `<svg viewBox="0 0 64 64" aria-hidden="true">
    ${antenna}${ears}
    <path d="M14 64c0-8 7-13 18-13s18 5 18 13z" fill="${k.body}" opacity=".75"/>
    <rect x="11" y="13" width="42" height="34" rx="${k.r}" fill="${k.body}"/>
    <rect x="17" y="20" width="30" height="20" rx="${Math.max(4, k.r - 5)}" fill="${FACE}"/>
    ${eyes}
    <path d="M28 35.5h8" stroke="${GLOW}" stroke-width="1.8" stroke-linecap="round" opacity=".7"/>
  </svg>`;
}

export const COACHES = [
  { elo: 400, name: 'Helen' },
  { elo: 800, name: 'Arthur' },
  { elo: 1200, name: 'Margaret' },
  { elo: 1600, name: 'Walter' },
  { elo: 2000, name: 'Edith' },
  { elo: 2400, name: 'Henry' },
];

const PEOPLE = {
  400: { skin: '#f0c9a6', hair: '#8a5a3b', shirt: '#8fae94', style: 'long' },
  800: { skin: '#e2b08a', hair: '#3a2d26', shirt: '#9a7b5c', style: 'parted' },
  1200: { skin: '#f3d2b8', hair: '#c9c6c0', shirt: '#7f8fbf', style: 'bun', glasses: true },
  1600: { skin: '#c68d66', hair: '#8f8c88', shirt: '#b56d55', style: 'short', mustache: true },
  2000: { skin: '#9c6747', hair: '#24201e', shirt: '#9b7bb3', style: 'bob', glasses: true },
  2400: { skin: '#eebf9c', hair: '#e7e4de', shirt: '#c9a64e', style: 'bald', beard: true },
};

function personSvg(elo) {
  const p = PEOPLE[elo] ?? PEOPLE[400];
  const hairBack = {
    long: `<path d="M18 30c-2-13 6-19 14-19s16 6 14 19l1 15c-3 1-6-1-7-4V28H24v13c-1 3-4 5-7 4z" fill="${p.hair}"/>`,
    bob: `<path d="M18 31c-1-12 6-19 14-19s15 7 14 19v9c-2 1-4 0-5-2V27H23v11c-1 2-3 3-5 2z" fill="${p.hair}"/>`,
    bun: `<circle cx="32" cy="10.5" r="5.5" fill="${p.hair}"/>`,
  }[p.style] ?? '';
  const hairTop = {
    long: `<path d="M20 28c0-9 5-15 12-15s12 6 12 15c-4-1-9-4-11-8-2 4-8 7-13 8z" fill="${p.hair}"/>`,
    bob: `<path d="M20 29c0-10 5-16 12-16s12 6 12 16c-6 0-14-3-17-8-1 3-4 6-7 8z" fill="${p.hair}"/>`,
    bun: `<path d="M20 28c0-9 5-14 12-14s12 5 12 14c-2-4-6-7-12-7s-10 3-12 7z" fill="${p.hair}"/>`,
    parted: `<path d="M20 27c-1-9 5-14 12-14 8 0 13 5 12 14-2-3-4-5-8-6l-4 3-1-4c-5 0-9 3-11 7z" fill="${p.hair}"/>`,
    short: `<path d="M20 26c0-8 5-12 12-12s12 4 12 12c-3-3-7-4-12-4s-9 1-12 4z" fill="${p.hair}"/>`,
    bald: `<path d="M19.5 31c-1-4 0-7 2-8l1 8zM44.5 31c1-4 0-7-2-8l-1 8z" fill="${p.hair}"/>`,
  }[p.style];
  const glasses = p.glasses
    ? `<g fill="none" stroke="#2b2a28" stroke-width="1.4"><circle cx="27" cy="30" r="3.8"/><circle cx="37" cy="30" r="3.8"/><path d="M30.8 30h2.4"/></g>`
    : '';
  const beard = p.beard
    ? `<path d="M20.5 31c0 10 5 15 11.5 15s11.5-5 11.5-15c-2 3-5 5-11.5 5s-9.5-2-11.5-5z" fill="${p.hair}"/>`
    : '';
  const mustache = p.mustache || p.beard
    ? `<path d="M27 36.5c2-2 4-2 5-1 1-1 3-1 5 1-2 1-4 1-5 0-1 1-3 1-5 0z" fill="${p.hair}"/>`
    : `<path d="M29 37c2 1.5 4 1.5 6 0" stroke="#7a4a35" stroke-width="1.4" fill="none" stroke-linecap="round"/>`;
  return `<svg viewBox="0 0 64 64" aria-hidden="true">
    ${hairBack}
    <path d="M12 64c0-10 8-15 20-15s20 5 20 15z" fill="${p.shirt}"/>
    <path d="M27 42h10v9c-2 2-8 2-10 0z" fill="${p.skin}" style="filter:brightness(.9)"/>
    <ellipse cx="32" cy="30" rx="12" ry="13.5" fill="${p.skin}"/>
    ${beard}${hairTop}
    <circle cx="27" cy="30" r="1.4" fill="#2b2a28"/><circle cx="37" cy="30" r="1.4" fill="#2b2a28"/>
    ${glasses}${mustache}
  </svg>`;
}

const wrap = (inner, cls = '') => `<span class="av ${cls}" aria-hidden="true">${inner}</span>`;

export const robotAvatar = (elo) => wrap(robotSvg(elo), 'av-robot');
export const coachAvatar = (elo) => wrap(personSvg(elo), 'av-coach');
export const coachName = (elo) => COACHES.find((c) => c.elo === elo)?.name ?? '코치';
export const pieceAvatar = (role, color = 'white') => wrap(`<piece class="${role} ${color}"></piece>`, 'av-piece cg-wrap');
export const localAvatar = () => wrap('<piece class="pawn white"></piece><piece class="pawn black"></piece>', 'av-local cg-wrap');
export const logoAvatar = (url) => wrap(`<img src="${url}" alt="" />`, 'av-logo');

export const AVATAR_CSS = `
  .av { flex: none; position: relative; display: inline-grid; place-items: center; width: var(--av, 28px); height: var(--av, 28px); }
  .av svg { width: 100%; height: 100%; display: block; overflow: visible; }
  .av piece { position: absolute; inset: 0; width: auto; height: auto; transform: none; background-size: contain; background-position: center bottom; background-repeat: no-repeat; will-change: auto; }
  .av-local piece:first-child { inset: 0 34% 0 -6%; }
  .av-local piece:last-child { inset: 0 -6% 0 34%; }
  .av-logo img { width: 70%; height: auto; }
`;
