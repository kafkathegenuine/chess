/**
 * PGN의 White/Black 이름과 Date 표기. GameSession과 pgn.js가 같은 규칙을 쓰도록 한곳에 둔다.
 */

/** @param {{ mode: string, myColor: string|null, botElo: number|null, opponent?: object|null }} game */
export function playerName(game, color) {
  if (game.mode === 'local' || game.mode === 'imported' || !game.myColor) return '?';
  if (color === game.myColor) return 'Me';
  if (game.mode === 'online') return game.opponent?.nickname || 'Opponent';
  return game.botElo ? `Bot ${game.botElo}` : 'Bot';
}

/** ISO 시각 → 현지 날짜 "YYYY.MM.DD" */
export function pgnDate(iso) {
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())}`;
}

/** "YYYY.MM.DD" → 그날 현지 자정의 ISO 시각, 형식이 틀리면 null */
export function isoFromPgnDate(text) {
  const m = /^(\d{4})\.(\d{2})\.(\d{2})$/.exec(text ?? '');
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toISOString();
}
