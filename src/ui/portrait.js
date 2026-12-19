import logoUrl from '../assets/logo.png';
import coachUrl from '../assets/avatars/coach.png';
import { icon } from './icons.js';

/** 봇 레벨 → 초상화 기물: 레벨이 높을수록 점수가 높은 기물 */
export const BOT_PIECE = { 400: 'pawn', 800: 'knight', 1200: 'bishop', 1600: 'rook', 2000: 'queen', 2400: 'king' };

/** 프로필 이미지로 고를 수 있는 기본 그림 */
export const AVATAR_PRESETS = [
  { type: 'logo' },
  ...['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'].map((role) => ({ type: 'piece', role })),
];

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const piece = (role, color = 'white') => `<piece class="${role} ${color}"></piece>`;

// 봇은 레벨마다 캐릭터 한 명(src/bot/bots.js, 그림 bot-{elo}.webp). 코치는 프리렌 한 장
const AVATAR_URLS = import.meta.glob('../assets/avatars/bot-*.webp', { eager: true, query: '?url', import: 'default' });
const avatarUrl = (kind, elo) => AVATAR_URLS[`../assets/avatars/${kind}-${elo}.webp`] ?? AVATAR_URLS[`../assets/avatars/${kind}-400.webp`];

/** 봇 초상화. 크기는 CSS 변수 --pt(기본 28px) */
export function botPortrait(elo) {
  return `<span class="portrait portrait-bot" aria-hidden="true"><img src="${avatarUrl('bot', elo)}" alt="" /></span>`;
}

/** 코치 초상화(레벨과 관계없이 같은 얼굴). 둥근 모서리 정사각형 */
export function coachPortrait() {
  return `<span class="portrait portrait-coach" aria-hidden="true"><img src="${coachUrl}" alt="" /></span>`;
}

/** 로컬 게임: 백 폰과 흑 폰이 반씩 겹친 그림 */
export function localPortrait() {
  return `<span class="portrait portrait-local cg-wrap" aria-hidden="true">${piece('pawn', 'white')}${piece('pawn', 'black')}</span>`;
}

/** 게임 기록의 상대 초상화 */
export function gamePortrait(g) {
  if (g.mode === 'bot') return botPortrait(g.botElo);
  if (g.mode === 'coach') return coachPortrait(g.botElo);
  if (g.mode === 'local') return localPortrait();
  if (g.mode === 'online') return avatarPortrait(g.opponent?.avatar);
  return `<span class="portrait portrait-imported" aria-hidden="true">${icon('upload', 16)}</span>`;
}

/** 내 프로필 이미지 */
export function avatarPortrait(avatar) {
  if (avatar?.type === 'photo' && /^data:image\//.test(avatar.dataUrl)) {
    return `<span class="portrait portrait-me" aria-hidden="true"><img src="${esc(avatar.dataUrl)}" alt="" /></span>`;
  }
  if (avatar?.type === 'piece' && BOT_PIECE_ROLES.has(avatar.role)) {
    return `<span class="portrait portrait-me cg-wrap" aria-hidden="true">${piece(avatar.role)}</span>`;
  }
  return `<span class="portrait portrait-me portrait-logo" aria-hidden="true"><img src="${logoUrl}" alt="" /></span>`;
}

const BOT_PIECE_ROLES = new Set(Object.values(BOT_PIECE));

/**
 * 보드 위·아래 선수 줄의 초상화: 나는 프로필 이미지, 상대는 봇·코치 초상화.
 * 로컬·가져온 게임은 두지 않는다.
 */
export function stripPortrait(g, color, avatar) {
  if (!g.myColor || g.mode === 'local' || g.mode === 'imported') return '';
  return color === g.myColor ? avatarPortrait(avatar) : gamePortrait(g);
}
