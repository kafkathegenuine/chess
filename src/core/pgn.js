import { Chess } from 'chess.js';
import { GameSession } from './game-session.js';
import { recordFromSession, movesFromPgn } from './record.js';
import { cleanTime, parseTime } from './time-control.js';
import { playerName, pgnDate, isoFromPgnDate } from './players.js';

/**
 * 기록 ↔ PGN. 백업·복원과 다른 앱과의 호환을 위해
 * 표준 헤더 + 앱 헤더(GameId, Mode, ...) + Lichess 형식 [%eval] 주석을 쓴다.
 */

const MODES = ['local', 'bot', 'coach', 'online', 'imported'];
const EXTERNAL_ENDS = ['resign', 'draw-agreed', 'abandoned', 'left', 'timeout'];

function header(name, value) {
  return `[${name} "${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`;
}

function evalText(ev) {
  if (ev.mate != null) return `#${ev.mate}`;
  return String(Math.round(ev.cp) / 100);
}

/** @returns {string} 한 게임의 PGN */
export function exportPgn(record) {
  const lines = [
    header('Event', 'Casual Game'),
    header('Site', 'Personal Chess App'),
    header('Date', pgnDate(record.createdAt)),
    header('White', playerName(record, 'white')),
    header('Black', playerName(record, 'black')),
    header('Result', record.result),
  ];
  if (record.startFen) lines.push(header('SetUp', '1'), header('FEN', record.startFen));
  lines.push(header('GameId', record.id), header('Mode', record.mode));
  if (record.botElo != null) lines.push(header('BotElo', record.botElo));
  if (record.myColor) lines.push(header('MyColor', record.myColor));
  const time = parseTime(record.time);
  if (time) lines.push(header('TimeControl', `${time.minutes * 60}+${time.increment}`)); // PGN 표준: 초+추가 초
  if (record.termination) lines.push(header('Termination', record.termination));
  lines.push(header('CreatedAt', record.createdAt));

  const moves = movesFromPgn(record.pgn);
  const start = new Chess(record.startFen ?? undefined);
  let moveNo = start.moveNumber();
  let whiteToMove = start.turn() === 'w';
  const parts = [];
  let needNumber = true; // 흑 차례에서 시작하거나 주석 뒤면 "N..."를 붙인다
  moves.forEach((m, i) => {
    if (whiteToMove) parts.push(`${moveNo}. ${m.san}`);
    else parts.push(needNumber ? `${moveNo}... ${m.san}` : m.san);
    const ev = record.evals?.[i + 1];
    needNumber = Boolean(ev);
    if (ev) parts.push(`{ [%eval ${evalText(ev)}] }`);
    if (!whiteToMove) moveNo++;
    whiteToMove = !whiteToMove;
  });
  parts.push(record.result);

  return `${lines.join('\n')}\n\n${parts.join(' ')}\n`;
}

/** @returns {string} 여러 게임을 빈 줄로 이은 PGN */
export function exportPgns(records) {
  return records.map(exportPgn).join('\n');
}

function parseEvalComment(comment) {
  const m = /\[%eval\s+(#?)(-?\d+(?:\.\d+)?)\]/.exec(comment ?? '');
  if (!m) return null;
  const n = Number(m[2]);
  return m[1]
    ? { cp: null, mate: n, best: null, pv: [], depth: null }
    : { cp: Math.round(n * 100), mate: null, best: null, pv: [], depth: null };
}

function parseOne(text) {
  const c = new Chess();
  c.loadPgn(text);
  const h = c.getHeaders();
  const moves = c.history({ verbose: true });

  const mode = MODES.includes(h.Mode) ? h.Mode : 'imported';
  const botElo = /^\d+$/.test(h.BotElo ?? '') ? Number(h.BotElo) : null;
  const myColor = h.MyColor === 'white' || h.MyColor === 'black' ? h.MyColor : null;
  const createdAt =
    (h.CreatedAt && !Number.isNaN(Date.parse(h.CreatedAt)) ? new Date(h.CreatedAt).toISOString() : null) ??
    isoFromPgnDate(h.Date) ??
    new Date().toISOString();

  const s = new GameSession({
    id: h.GameId || undefined,
    mode,
    botElo,
    myColor,
    startFen: h.SetUp === '1' && h.FEN ? h.FEN : null,
    createdAt,
  });
  const tc = /^(\d+)(?:\+(\d+))?$/.exec(h.TimeControl ?? '');
  for (const m of moves) {
    if (!s.move(m.from, m.to, m.promotion)) throw new Error(`둘 수 없는 수: ${m.san}`);
  }
  // 남은 시간은 PGN에 없다: 시간 설정만 되살린다
  const time = tc ? cleanTime(`${Number(tc[1]) / 60}+${Number(tc[2] ?? 0)}`) : null;
  if (time && mode !== 'imported') s.setClock(time);
  // 판에서 끝나지 않은 게임은 헤더의 결과로 끝낸다. 가져온 게임은 이어서 두지 않는다.
  if (s.status === 'ongoing') {
    const result = ['1-0', '0-1', '1/2-1/2'].includes(h.Result) ? h.Result : '*';
    s.endExternally({ termination: EXTERNAL_ENDS.includes(h.Termination) ? h.Termination : null, result });
  }

  const comments = new Map(c.getComments().map((x) => [x.fen, x.comment]));
  const evals = [null, ...moves.map((m) => parseEvalComment(comments.get(m.after)))];
  return recordFromSession(s, { evals });
}

/**
 * @param {string} text 하나 이상의 게임이 든 PGN
 * @returns {{ records: object[], failed: number }}
 */
export function parsePgns(text) {
  const chunks = text
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n(?=\s*\[)/)
    .map((t) => t.trim())
    .filter(Boolean);
  const records = [];
  let failed = 0;
  for (const chunk of chunks) {
    try {
      records.push(parseOne(chunk));
    } catch {
      failed++;
    }
  }
  return { records, failed };
}
