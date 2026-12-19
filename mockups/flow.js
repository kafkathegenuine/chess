// C 시안: 대국 중 → 게임 끝 창 → 리뷰 요약 → 한 수씩 복기 (시안 전용, 앱 코드 아님)
// 실제 한 판(레갈의 메이트)을 chess.js로 돌린다. 대국 중에는 정해진 수만 둘 수 있고 봇이 응수한다.
import { Chessground } from 'chessground';
import 'chessground/assets/chessground.base.css';
import 'chessground/assets/chessground.cburnett.css';
import { Chess } from 'chess.js';
import { gradeIcon } from '/src/ui/grade-icons.js';
import { coachPortrait, botPortrait, avatarPortrait } from '/src/ui/portrait.js';
import { refractGlass } from '/src/ui/glass-refraction.js';
import { icon } from '/src/ui/icons.js';
import { HOME_BACKGROUNDS } from '/src/ui/home-backgrounds.js';

/* ---------- 게임 데이터 (평가·등급은 가짜지만 수는 진짜) ---------- */
const SANS = ['e4', 'e5', 'Nf3', 'd6', 'Bc4', 'Bg4', 'Nc3', 'g6', 'Nxe5', 'Bxd1', 'Bxf7+', 'Ke7', 'Nd5#'];
const GRADES = ['book', 'book', 'book', 'book', 'book', 'book', 'book', 'mistake', 'brilliant', 'blunder', 'best', 'best', 'best'];
// 국면마다 평가(0 = 시작). 백 기준
const EVALS = [{ cp: 20 }, { cp: 30 }, { cp: 25 }, { cp: 35 }, { cp: 30 }, { cp: 40 }, { cp: 35 }, { cp: 40 }, { cp: 160 }, { cp: 150 }, { mate: 3 }, { mate: 2 }, { mate: 1 }, { end: '1-0' }];
// 수마다 코치 설명, 더 좋은 수(있으면)
const NOTE = {
  7: { text: 'g6는 e5 폰을 지키지 않아요. 백이 Nxe5로 바로 덤빌 수 있어요.', alt: 'Nf6', altUci: 'g8f6' },
  8: { text: '퀸을 내주는 탁월한 수예요! 비숍으로 퀸을 잡으면 세 수 안에 메이트가 나와요.' },
  9: { text: '퀸을 잡으면 안 됐어요. 메이트를 피할 수 없게 돼요.', alt: 'dxe5', altUci: 'd6e5' },
  10: { text: '체크로 킹을 앞으로 끌어내요. 메이트까지 두 수.' },
  11: { text: '킹이 갈 곳이 여기밖에 없어요.' },
  12: { text: '체크메이트! 나이트 둘과 비숍이 킹을 가뒀어요. 레갈의 메이트예요.' },
};
const SENT = { brilliant: '탁월한 수예요', great: '매우 좋은 수예요', best: '최고의 수예요', excellent: '훌륭한 수예요', good: '좋은 수예요', book: '이론에 있는 수예요', inaccuracy: '부정확한 수예요', mistake: '실수예요', miss: '기회를 놓쳤어요', blunder: '블런더예요' };
const LABEL = { brilliant: '탁월', great: '매우 좋음', best: '최고', excellent: '훌륭함', good: '좋음', book: '이론', inaccuracy: '부정확', mistake: '실수', miss: '놓친 수', blunder: '블런더' };
const SUMMARY = {
  acc: [96.4, 61.2],
  est: [1480, 900],
  phases: [{ name: '오프닝', v: [97, 78] }, { name: '중반', v: [95, 34] }, { name: '엔딩', v: [null, null] }],
  coach: '레갈의 함정을 정확히 썼어요! 퀸을 내준 Nxe5 한 수로 일곱 수 만에 체크메이트했어요.',
  opening: '필리도르 디펜스',
};
const START_PLY = 8; // 대국 중 시안은 g6 다음, 내 차례에서 시작
const LAST = SANS.length;

// 수를 한 번 돌려서 국면·수 정보를 만든다
const chess = new Chess();
const FENS = [chess.fen()];
const MOVES = SANS.map((san) => {
  const m = chess.move(san);
  FENS.push(chess.fen());
  return m;
});

/* ---------- 작은 선 아이콘 ---------- */
const PATHS = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  flag: '<path d="M6 21V4"/><path d="M6 4h11l-2.5 4L17 12H6"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 010 10h-3"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z"/>',
  flip: '<path d="M8 4v16M8 4L4.5 7.5M8 4l3.5 3.5"/><path d="M16 20V4M16 20l-3.5-3.5M16 20l3.5-3.5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  down: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  first: '<path d="M6 5v14M18 6l-7 6 7 6"/>',
  prev: '<path d="M15 6l-6 6 6 6"/>',
  next: '<path d="M9 6l6 6-6 6"/>',
  last: '<path d="M18 5v14M6 6l7 6-7 6"/>',
  play: '<path d="M8 5l11 7-11 7z" fill="currentColor"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="3"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 01-10 0z" fill="currentColor"/><path d="M7 6H4a3 3 0 003 4M17 6h3a3 3 0 01-3 4M12 14v4M8 21h8M9 18h6"/>',
  crown: '<path d="M4 17l-1-9 5 4 4-7 4 7 5-4-1 9z" fill="currentColor" stroke="none"/>',
  mate: '<path d="M7 5l10 14M17 5L7 19" stroke-width="3"/>',
  review: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/><path d="M8.5 11l2 2 3.5-3.5"/>',
  book: '<path d="M4 5c3-1 5-1 8 1v14c-3-2-5-2-8-1zM20 5c-3-1-5-1-8 1v14c3-2 5-2 8-1z"/>',
};
const ic = (n, cls = 'ic') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[n]}</svg>`;

/* ---------- 상태 ---------- */
const S = {
  mode: 'play', // play | over | summary | review
  ply: START_PLY,
  popup: false,
  popupReady: false,
  progress: 100, // 리뷰 요약 분석 진행률
  explain: false, // 복기: 더 좋은 수 보기
  hint: false, // 대국: 힌트 화살표
  autoplay: null,
  maxPly: START_PLY, // 무르기 취소로 갈 수 있는 끝
  markPop: false,
};
const timers = new Set();
const later = (fn, ms) => {
  const t = setTimeout(() => {
    timers.delete(t);
    fn();
  }, ms);
  timers.add(t);
};
const clearTimers = () => {
  timers.forEach(clearTimeout);
  timers.clear();
  if (S.autoplay) clearInterval(S.autoplay);
  S.autoplay = null;
};

const $ = (s) => document.querySelector(s);
const ROLE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9 };

/* ---------- 평가 ---------- */
const winPct = (ev) => {
  if (ev.end) return ev.end === '1-0' ? 100 : ev.end === '0-1' ? 0 : 50;
  if (ev.mate != null) return ev.mate > 0 ? 100 : 0;
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368 * ev.cp)) - 1);
};
const evText = (ev) => {
  if (ev.end) return ev.end;
  if (ev.mate != null) return `M${Math.abs(ev.mate)}`;
  return `${ev.cp >= 0 ? '+' : '−'}${(Math.abs(ev.cp) / 100).toFixed(1)}`;
};

/* ---------- 보드 ---------- */
const cg = Chessground($('[data-bd]'), {
  coordinates: true,
  animation: { enabled: true, duration: 200 },
  highlight: { lastMove: true, check: true },
  movable: { free: false, color: 'white', showDests: true, events: { after: onUserMove } },
  draggable: { showGhost: true },
  drawable: { enabled: false, visible: true },
  premovable: { enabled: false },
});

function boardState() {
  const ply = S.ply;
  const m = MOVES[ply - 1];
  const turnWhite = ply % 2 === 0;
  const canMove = S.mode === 'play' && ply < LAST && turnWhite;
  const next = MOVES[ply];
  const dests = canMove ? new Map([[next.from, [next.to]]]) : new Map();
  const shapes = [];
  if (S.mode === 'play' && S.hint && canMove) shapes.push({ orig: next.from, dest: next.to, brush: 'paleGreen' });
  if (S.mode === 'review' && S.explain && ply > 0 && NOTE[ply - 1]?.altUci) {
    const u = NOTE[ply - 1].altUci;
    shapes.push({ orig: u.slice(0, 2), dest: u.slice(2, 4), brush: 'green' });
  }
  cg.set({
    fen: FENS[ply],
    lastMove: m ? [m.from, m.to] : undefined,
    check: m && m.san.includes('+') ? (turnWhite ? 'white' : 'black') : m?.san.includes('#') ? 'black' : false,
    turnColor: turnWhite ? 'white' : 'black',
    movable: { color: canMove ? 'white' : undefined, dests },
    drawable: { autoShapes: shapes },
  });
  if (m?.san.includes('#')) cg.set({ check: false });
}

function onUserMove() {
  S.hint = false;
  S.ply += 1;
  S.maxPly = S.ply;
  S.markPop = true;
  render();
  if (S.ply >= LAST) return later(gameOver, 700);
  later(() => {
    // 봇 응수
    S.ply += 1;
    S.maxPly = S.ply;
    S.markPop = false;
    render();
    if (S.ply >= LAST) later(gameOver, 700);
  }, 900);
}

/** 내용이 같으면 다시 그리지 않는다(초상화 이미지·애니메이션이 깜빡이지 않게) */
const drawn = new WeakMap();
function setHtml(el, html) {
  if (drawn.get(el) === html) return;
  drawn.set(el, html);
  el.innerHTML = html;
}

function gameOver() {
  S.mode = 'over';
  S.popup = true;
  S.popupReady = false;
  S.markPop = true;
  render();
  later(() => {
    S.popupReady = true;
    // 창을 다시 그리지 않고 말풍선과 칩만 바꾼다(창 등장 애니메이션이 다시 돌지 않게)
    const win = $('.win');
    if (!win) return render();
    const html = popupHtml();
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    win.querySelector('.w-coach .bubble').replaceWith(tmp.querySelector('.w-coach .bubble'));
    win.querySelector('.w-chips').replaceWith(tmp.querySelector('.w-chips'));
    drawn.set($('[data-modal]'), html);
  }, 2200);
}

/* 보드 위 표시 */
function squarePos(sq) {
  const f = sq.charCodeAt(0) - 97;
  const r = +sq[1] - 1;
  return `left:${f * 12.5}%;top:${(7 - r) * 12.5}%`;
}
function kingSquare(fen, color) {
  const c = new Chess(fen);
  for (const row of c.board()) for (const p of row) if (p && p.type === 'k' && p.color === color) return p.square;
  return null;
}
function renderMarks() {
  const el = $('[data-marks]');
  const out = [];
  const pop = S.markPop ? 'pop' : '';
  const m = MOVES[S.ply - 1];
  const isMine = m && m.color === 'w';
  // 봇 대국 중에는 평가하지 않는다: 등급 표시는 복기에서만
  const showGrade = m && S.mode === 'review';
  if (S.ply === LAST && S.mode !== 'review') {
    out.push(`<div class="mk ${pop}" style="${squarePos(kingSquare(FENS[LAST], 'b'))}"><span class="end lost">${ic('mate', '')}</span></div>`);
    out.push(`<div class="mk ${pop}" style="${squarePos(kingSquare(FENS[LAST], 'w'))}"><span class="end won">${ic('crown', '')}</span></div>`);
  } else if (showGrade) {
    out.push(`<div class="mk ${pop}" style="${squarePos(m.to)}">${gradeIcon(GRADES[S.ply - 1])}</div>`);
  }
  el.innerHTML = out.join('');
  S.markPop = false;
}

/* 선수 줄: 초상화, 이름, 잡은 기물 */
function renderStrips() {
  const got = { w: [], b: [] };
  MOVES.slice(0, S.ply).forEach((m) => m.captured && got[m.color].push(m.captured));
  const score = (arr) => arr.reduce((s, p) => s + VAL[p], 0);
  const lead = score(got.w) - score(got.b);
  const caps = (c) => {
    const opp = c === 'w' ? 'black' : 'white';
    const l = c === 'w' ? lead : -lead;
    return `<span class="caps cg-wrap">${got[c].sort((a, b) => VAL[a] - VAL[b]).map((p) => `<piece class="${ROLE[p]} ${opp}"></piece>`).join('')}</span>${l > 0 ? `+${l}` : ''}`;
  };
  setHtml($('[data-top]'), `${botPortrait(1200)}<span class="who">봇 1200<small>${caps('b')}</small></span>`);
  setHtml($('[data-bottom]'), `${avatarPortrait(null)}<span class="who">나<small>${caps('w')}</small></span>`);
}

function renderEval() {
  const on = S.mode === 'summary' || S.mode === 'review';
  $('[data-tbl]').classList.toggle('no-eval', !on);
  const ev = EVALS[S.ply];
  const w = winPct(ev);
  $('[data-eval] .fill').style.height = `${w}%`;
  const span = $('[data-eval] span');
  span.textContent = evText(ev).replace('+', '').replace('−', '');
  span.className = w >= 50 ? 'w' : 'b';
}

/* ---------- 기보 ---------- */
function moveHtml(i, { grades }) {
  const m = MOVES[i];
  if (!m) return '<span></span>';
  const g = GRADES[i];
  const showIcon = grades && ['brilliant', 'great', 'book', 'best', 'inaccuracy', 'mistake', 'miss', 'blunder'].includes(g) && !(g === 'best' && i > 9);
  const fig = m.piece !== 'p' && !m.san.startsWith('O') ? `<span class="fig cg-wrap"><piece class="${ROLE[m.piece]} ${m.color === 'w' ? 'white' : 'black'}"></piece></span>` : '';
  const san = fig ? m.san.slice(1) : m.san;
  return `<span class="mv ${grades ? `g-${g}` : ''} ${S.ply === i + 1 ? 'on' : ''}" data-ply="${i + 1}">${showIcon ? gradeIcon(g) : ''}${fig}${san}</span>`;
}
function movesHtml({ upto, grades }) {
  let rows = '';
  for (let i = 0; i < upto; i += 2) {
    rows += `<div class="mrow"><span class="n">${i / 2 + 1}.</span>${moveHtml(i, { grades })}${i + 1 < upto ? moveHtml(i + 1, { grades }) : '<span></span>'}</div>`;
  }
  return `<div class="moves" data-moves>${rows}</div>`;
}

/* ---------- 그래프 ---------- */
function graphHtml(h, { cur = null, progress = 100 } = {}) {
  const W = 400;
  const n = LAST;
  const xy = (i) => [(i / n) * W, h * (1 - winPct(EVALS[i]) / 100)];
  const shown = Math.max(1, Math.round((progress / 100) * n));
  if (progress < 100) {
    return `<div class="graph" style="height:${h}px"><div class="prog">분석 중 ${progress}%</div><div class="bar" style="width:${progress}%"></div></div>`;
  }
  const pts = EVALS.slice(0, shown + 1).map((_, i) => xy(i).map((v) => v.toFixed(1)).join(','));
  const dots = GRADES.map((g, i) => (['brilliant', 'great', 'mistake', 'miss', 'blunder', 'inaccuracy'].includes(g) ? `<circle cx="${xy(i + 1)[0]}" cy="${xy(i + 1)[1]}" r="4.5" fill="var(--grade-${g})" stroke="#fff" stroke-width="1.5"/>` : '')).join('');
  const line = cur == null ? '' : `<line x1="${xy(cur)[0]}" x2="${xy(cur)[0]}" y1="0" y2="${h}" stroke="#f0c03a" stroke-width="2"/>`;
  return `<div class="graph" data-graph style="height:${h}px"><svg viewBox="0 0 ${W} ${h}" preserveAspectRatio="none" width="100%" height="${h}">
    <polygon points="0,${h} ${pts.join(' ')} ${xy(shown)[0]},${h}" fill="#f1f1ee"/>
    <line x1="0" x2="${W}" y1="${h / 2}" y2="${h / 2}" stroke="#888" stroke-dasharray="3 3" opacity=".5"/>
    ${line}${dots}</svg></div>`;
}

/* ---------- 패널: 대국 중 / 게임 끝 ---------- */
// 봇 대국: 말하는 쪽은 봇. 수를 평가하지 않고 그냥 말을 건다(평가는 게임이 끝난 뒤 리뷰에서 코치가)
const BOT_SAY = {
  8: '자, 네 차례야. 어디 한번 해 봐.',
  9: '어? 퀸이 그냥 서 있네?',
  10: '퀸 잘 먹겠습니다!',
  11: '앗, 체크?',
  12: '괜찮아, 아직 버틸 수 있어.',
};
function botSay() {
  if (S.mode === 'over') return '졌다… 잘 뒀어! 한 판 더 할래?';
  return BOT_SAY[S.ply] ?? '음…';
}
// 대국 중 패널: 봇 말풍선 + 기보만. 나가기·무승부·기권은 위 줄(앱 그대로), 두기 도구는 아래 유리 줄
function panelPlay() {
  return `
    <div class="p-coach">${botPortrait(1200)}<div class="bubble"><p style="margin:0">${botSay()}</p></div></div>
    <div class="side-cap">기보<span>${SUMMARY.opening}</span></div>
    ${movesHtml({ upto: S.ply, grades: false })}`;
}

/** 위 줄: 앱의 .play-top 그대로(왼쪽 나가기 동그라미, 오른쪽 알약에 무승부·기권) */
function topHtml() {
  const ended = S.mode === 'over';
  const btn = (name, label, extra = '') => `<button class="icon-btn ${extra}" title="${label}" aria-label="${label}">${icon(name, 21)}</button>`;
  return `<div class="play-exit">${btn('exit', '나가기')}</div>
    <div class="play-acts">${ended ? '' : `${btn('handshake', '무승부 제안')}${btn('flag', '기권', 'danger')}`}</div>`;
}

/** 아래 유리 줄: 무르기 · 무르기 취소 · 힌트 (끝나면 게임 리뷰 버튼) */
function dockHtml() {
  if (S.mode === 'over') return `<button class="btn-go" data-go-review>${ic('review')} 게임 리뷰</button>`;
  const canUndo = S.ply > START_PLY;
  const canRedo = S.ply < S.maxPly;
  return `<div class="dock glass" data-dock-bar>
    <button class="icon-btn" data-undo title="무르기 (Ctrl+Z)" ${canUndo ? '' : 'disabled'}>${icon('undo', 23)}</button>
    <button class="icon-btn" data-redo title="무르기 취소 (Ctrl+Y)" ${canRedo ? '' : 'disabled'}>${icon('redo', 23)}</button>
    <button class="icon-btn ${S.hint ? 'on' : ''}" data-hint title="힌트">${icon(S.hint ? 'bulbOn' : 'bulb', 23)}</button>
  </div>`;
}

/* 게임 끝 창 */
function popupHtml() {
  const ready = S.popupReady;
  const top = [['brilliant', 1], ['best', 3], ['book', 4]];
  const chips = top
    .map(([g, n], i) =>
      ready
        ? `<div class="w-chip in" style="animation-delay:${i * 90}ms"><b>${gradeIcon(g)}${n}</b>${LABEL[g]}</div>`
        : `<div class="w-chip loading">${gradeIcon(['miss', 'blunder', 'mistake'][i])}</div>`,
    )
    .join('');
  // 결과 창의 말은 봇이 한다(평가는 칩 숫자만, 코치는 리뷰에서 나온다)
  return `<div class="win glass" role="dialog" aria-label="게임 결과"><div class="tint"></div>
    <button class="x" data-close aria-label="닫기">${ic('x')}</button>
    <div class="w-title">${ic('trophy')}봇 1200을 이겼어요!</div>
    <div class="w-sub">체크메이트 · 7수</div>
    <div class="w-coach">${botPortrait(1200)}<div class="bubble">${ready ? 'Nxe5에 완전히 당했어! 퀸을 미끼로 쓸 줄이야. 한 판 더 할래?' : '<span class="dots">으… 졌다. 어디서 꼬였는지 보는 중</span>'}</div></div>
    <div class="w-chips">${chips}</div>
    <button class="btn-go" data-go-review>${ic('review')} 게임 리뷰</button>
    <div class="w-two"><button class="btn-dim">다른 봇</button><button class="btn-dim">재대국</button></div>
  </div>`;
}

/* ---------- 패널: 리뷰 요약 ---------- */
function counts(side) {
  const c = {};
  GRADES.forEach((g, i) => {
    if (i % 2 === side) c[g] = (c[g] ?? 0) + 1;
  });
  return c;
}
function panelSummary() {
  const done = S.progress >= 100;
  const cm = counts(0);
  const cb = counts(1);
  const color = (v) => (v >= 90 ? 'var(--grade-best)' : v >= 75 ? 'var(--grade-excellent)' : v >= 60 ? 'var(--grade-inaccuracy)' : 'var(--grade-blunder)');
  const track = (v) =>
    !done ? '<div class="tr"><i style="width:0"></i></div>' : v == null ? '<div class="tr none"><span>안 감</span></div>' : `<div class="tr"><i style="width:${v}%;background:${color(v)}"></i><span>${v}</span></div>`;
  const num = (v) => (done ? v : '<span class="sk" style="width:84px;height:36px"></span>');
  const est = (v) => (done ? `이번 게임 레이팅 ${v}` : '<span class="sk" style="width:110px;height:12px"></span>');
  const ORDER = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder'];
  return `
    <div class="p-head"><button class="back" data-back-game title="게임으로">${ic('back')}</button>${gradeIcon('best')} 게임 리뷰</div>
    <div class="p-coach">${coachPortrait()}<div class="bubble">${done ? SUMMARY.coach : '평가 그래프는 수마다 누가 얼마나 유리한지 보여줘요. 위로 갈수록 백이 유리해요.'}</div></div>
    <div class="s-body ${done ? '' : 'loading'}">
      ${graphHtml(68, { progress: S.progress })}
      <div class="acc">
        <div class="acc-c me"><span class="who">${avatarPortrait(null)}나 · 승</span><b>${num(SUMMARY.acc[0])}</b><small>정확도 · ${est(SUMMARY.est[0])}</small></div>
        <div class="acc-c"><span class="who">${botPortrait(1200)}봇 1200</span><b>${num(SUMMARY.acc[1])}</b><small>정확도 · ${est(SUMMARY.est[1])}</small></div>
      </div>
      <div class="sec">단계별 정확도</div>
      <div class="phase">
        <div class="ph hd"><span></span><span>나</span><span>봇</span></div>
        ${SUMMARY.phases.map((p) => `<div class="ph"><span>${p.name}</span>${track(p.v[0])}${track(p.v[1])}</div>`).join('')}
      </div>
      <div class="sec">수 등급 <span style="font-weight:500">(나 · 봇)</span></div>
      <div class="chips">
        ${ORDER.map((g) => {
          const a = done ? cm[g] ?? 0 : 0;
          const b = done ? cb[g] ?? 0 : 0;
          return `<div class="chip ${done && !a && !b ? 'zero' : ''}">${gradeIcon(g)}<span>${LABEL[g]}</span><b>${a} <em>· ${b}</em></b></div>`;
        }).join('')}
      </div>
    </div>
    <div class="s-foot"><button class="btn-dim">새 게임</button><button class="btn-go" data-start-review ${done ? '' : 'disabled'}>복기 시작</button></div>`;
}

/* ---------- 패널: 한 수씩 복기 ---------- */
function reviewCoach() {
  if (S.ply === 0) return `<div class="bh">처음 국면</div><p>'다음'을 누르거나 → 키로 한 수씩 넘겨 봐요.</p>`;
  const i = S.ply - 1;
  const m = MOVES[i];
  const g = GRADES[i];
  const ev = EVALS[S.ply];
  const note = NOTE[i];
  const who = m.color === 'w' ? '' : '봇의 ';
  const text = note?.text ?? (g === 'book' ? '많이 두는 수예요. 여기까지는 정석대로 가고 있어요.' : '');
  const alt = S.explain && note?.alt ? `<div class="alt">더 좋은 수: ${note.alt}</div>` : '';
  return `<div class="bh">${gradeIcon(g)}<span>${who}${m.san} ${SENT[g]}</span><span class="ev ${winPct(ev) < 50 ? 'dark' : ''}">${evText(ev)}</span></div><p>${text}</p>${alt}`;
}
function panelReview() {
  const hasAlt = S.ply > 0 && NOTE[S.ply - 1]?.alt;
  return `
    <div class="p-head"><button class="back" data-back-summary title="요약으로">${ic('back')}</button>${gradeIcon('best')} 게임 리뷰</div>
    <div class="p-coach tall">${coachPortrait()}<div class="bubble">${reviewCoach()}</div></div>
    <div class="r-two">
      <button class="btn-dim ${S.explain ? 'on' : ''}" data-explain ${hasAlt ? '' : 'disabled'}>${ic('bulb')} 더 좋은 수</button>
      <button class="btn-go" data-next ${S.ply >= LAST ? 'disabled' : ''}>${ic('arrow')} 다음</button>
    </div>
    ${movesHtml({ upto: LAST, grades: true })}
    <div class="r-graph">${graphHtml(64, { cur: S.ply })}</div>
    <div class="r-nav">
      <button data-first>${ic('first')}</button><button data-prev>${ic('prev')}</button>
      <button data-auto>${ic(S.autoplay ? 'pause' : 'play')}</button>
      <button data-next>${ic('next')}</button><button data-last>${ic('last')}</button>
    </div>`;
}

/* ---------- 그리기 ---------- */
let liveWin = null;
function render() {
  boardState();
  renderMarks();
  renderStrips();
  renderEval();
  const panel = $('[data-panel]');
  setHtml(panel, S.mode === 'summary' ? panelSummary() : S.mode === 'review' ? panelReview() : panelPlay());
  setHtml($('[data-modal]'), S.mode === 'over' && S.popup ? popupHtml() : '');
  const playing = S.mode === 'play' || S.mode === 'over';
  $('[data-col]').classList.toggle('playing', playing);
  setHtml($('[data-ptop]'), playing ? topHtml() : '');
  setHtml($('[data-dock]'), playing ? dockHtml() : '');
  const bar = $('[data-dock-bar]');
  if (bar && !bar.__lg) bar.__lg = refractGlass(bar); // 아래 유리 줄에도 굴절
  const win = $('.win');
  if (liveWin && liveWin !== win) liveWin.__lg?.destroy(); // 닫힌 창의 필터 정리
  if (win && !win.__lg) win.__lg = refractGlass(win); // 새로 뜬 결과 창에 굴절 유리
  liveWin = win;
  const on = panel.querySelector('.mv.on');
  const list = panel.querySelector('[data-moves]');
  if (list) {
    if (on) on.scrollIntoView({ block: 'nearest' });
    else list.scrollTop = list.scrollHeight;
  }
  document.querySelectorAll('[data-step]').forEach((b) => b.classList.toggle('on', b.dataset.step === S.mode));
  measure();
}

function go(ply) {
  S.ply = Math.max(0, Math.min(LAST, ply));
  S.explain = false;
  S.markPop = true;
  render();
}

function startSummary() {
  clearTimers();
  S.mode = 'summary';
  S.popup = false;
  S.ply = LAST;
  S.progress = 0;
  render();
  // 진행 중에는 진행률 글자와 막대만 바꾼다(패널을 통째로 다시 그리면 초상화·말풍선이 깜빡인다)
  const tick = () => {
    S.progress = Math.min(100, S.progress + 4 + Math.round(Math.random() * 5));
    if (S.progress >= 100) return render();
    const prog = document.querySelector('.graph .prog');
    const bar = document.querySelector('.graph .bar');
    if (prog) prog.textContent = `분석 중 ${S.progress}%`;
    if (bar) bar.style.width = `${S.progress}%`;
    later(tick, 70);
  };
  later(tick, 300);
}

function setStep(step) {
  clearTimers();
  S.hint = false;
  S.explain = false;
  if (step === 'play') Object.assign(S, { mode: 'play', ply: START_PLY, maxPly: START_PLY, popup: false });
  if (step === 'over') {
    S.ply = LAST;
    return gameOver();
  }
  if (step === 'summary') return startSummary();
  if (step === 'review') Object.assign(S, { mode: 'review', ply: 0, popup: false });
  render();
}

/* ---------- 입력 ---------- */
document.addEventListener('click', (e) => {
  const t = e.target.closest('button, [data-ply], [data-graph]');
  if (!t) return;
  const d = t.dataset;
  if ('step' in d) return setStep(d.step);
  if ('close' in d) {
    S.popup = false;
    return render();
  }
  if ('goReview' in d) return startSummary();
  if ('backGame' in d) {
    clearTimers();
    Object.assign(S, { mode: 'over', popup: false, ply: LAST });
    return render();
  }
  if ('backSummary' in d) {
    clearTimers();
    Object.assign(S, { mode: 'summary', progress: 100, ply: LAST });
    return render();
  }
  if ('startReview' in d) {
    Object.assign(S, { mode: 'review', ply: 0 });
    return render();
  }
  if ('hint' in d) {
    S.hint = !S.hint;
    return render();
  }
  if ('undo' in d) {
    // 내 수와 봇 응수를 한 번에 되돌린다(봇이 생각 중이면 내 수만)
    clearTimers();
    S.hint = false;
    S.ply = Math.max(START_PLY, S.ply - 2 + (S.ply % 2));
    return render();
  }
  if ('redo' in d) {
    S.ply = Math.min(S.maxPly, S.ply + 2);
    return render();
  }
  if ('explain' in d) {
    S.explain = !S.explain;
    return render();
  }
  if ('ply' in d && (S.mode === 'review' || S.mode === 'over')) return go(+d.ply);
  if ('graph' in d && S.mode === 'review') {
    const r = t.getBoundingClientRect();
    return go(Math.round(((e.clientX - r.left) / r.width) * LAST));
  }
  if ('next' in d) return go(S.ply + 1);
  if ('prev' in d) return go(S.ply - 1);
  if ('first' in d) return go(0);
  if ('last' in d) return go(LAST);
  if ('auto' in d) {
    if (S.autoplay) {
      clearInterval(S.autoplay);
      S.autoplay = null;
      return render();
    }
    if (S.ply >= LAST) S.ply = 0;
    S.autoplay = setInterval(() => {
      if (S.ply >= LAST) {
        clearInterval(S.autoplay);
        S.autoplay = null;
        return render();
      }
      go(S.ply + 1);
    }, 1100);
    return render();
  }
});
document.addEventListener('keydown', (e) => {
  if (S.mode !== 'review' && S.mode !== 'over') return;
  if (e.key === 'ArrowRight') go(S.ply + 1);
  if (e.key === 'ArrowLeft') go(S.ply - 1);
  if (e.key === 'Home') go(0);
  if (e.key === 'End') go(LAST);
});

/* 지금 앱의 보드 크기와 비교 */
function measure() {
  const now = Math.round(Math.max(260, Math.min(innerHeight - 290, innerWidth - 480, 760)));
  const mine = Math.round($('[data-bd]').getBoundingClientRect().width);
  $('[data-size]').textContent = `보드 ${mine}px · 지금 앱 ${now}px`;
}
addEventListener('resize', measure);

/* 배경: 앱의 홈 배경 6종을 그대로 깔아 본다(유리는 배경에 따라 밝은/어두운 톤) */
function setBg(id) {
  const bg = HOME_BACKGROUNDS.find((b) => b.id === id) ?? HOME_BACKGROUNDS[2];
  $('#bg').dataset.bg = bg.id;
  document.body.classList.toggle('bg-dark', bg.tone === 'dark');
  document.documentElement.style.backgroundColor = bg.base;
  document.querySelectorAll('[data-bg-id]').forEach((b) => b.classList.toggle('on', b.dataset.bgId === bg.id));
  try {
    localStorage.setItem('flow-mock-bg', bg.id);
  } catch {}
}
$('[data-bgpick]').innerHTML =
  '<span>배경</span>' +
  HOME_BACKGROUNDS.map((b) => `<button class="sw" data-bg-id="${b.id}" title="${b.name}" style="background:${b.swatch}"></button>`).join('');
$('[data-bgpick]').addEventListener('click', (e) => {
  const b = e.target.closest('[data-bg-id]');
  if (b) setBg(b.dataset.bgId);
});
let savedBg = 'golden';
try {
  savedBg = localStorage.getItem('flow-mock-bg') ?? 'golden';
} catch {}
setBg(savedBg);

// 늘 있는 유리(패널·시안 도구)에 크롬 굴절을 건다
['.panel', '.steps', '.bgpick'].forEach((s) => refractGlass($(s)));

render();
