// 큰 보드 + 게임 분석 시안 공용 (시안 전용, 앱 코드 아님)
// 보드 크기는 창 높이에서 선수 줄 두 개만 빼고 다 쓴다. 오른쪽 패널만 변형마다 다르다.
import { Chessground } from 'chessground';
import 'chessground/assets/chessground.base.css';
import 'chessground/assets/chessground.cburnett.css';
import { gradeIcon } from '/src/ui/grade-icons.js';
import { coachPortrait, botPortrait, avatarPortrait } from '/src/ui/portrait.js';
import { GAME, movePairs } from './shared.js';

export { gradeIcon, coachPortrait, botPortrait, avatarPortrait };

/** 끝난 게임 하나 (가짜 숫자) */
export const REVIEW = {
  me: { name: '나', acc: 88.1, est: 1350 },
  bot: { name: '봇 1200', elo: 1200, acc: 80.3, est: 1050 },
  result: '승리',
  sub: '체크메이트 · 41수 · 이탈리안 게임',
  coach: '오프닝에서 얻은 이점을 끝까지 잘 지켜서 이겼어요. 23수에서 한 번 기회를 놓친 것만 빼면 거의 흠이 없었어요.',
  // [나, 봇]
  counts: {
    brilliant: [0, 0],
    great: [1, 0],
    best: [12, 5],
    excellent: [17, 16],
    good: [2, 4],
    book: [4, 4],
    inaccuracy: [1, 2],
    mistake: [0, 3],
    miss: [1, 0],
    blunder: [0, 2],
  },
  // 단계별 정확도 [나, 봇] (null = 그 단계까지 안 감)
  phases: [
    { name: '오프닝', v: [94, 71] },
    { name: '중반', v: [86, 82] },
    { name: '엔딩', v: [null, null] },
  ],
  moments: [
    { ply: 15, move: '8. Nxe5', grade: 'great', side: 'me', text: '비숍을 내주는 대신 중앙 폰을 땄어요. 이 수로 형세가 확 기울었어요.' },
    { ply: 20, move: '10...Nd4', grade: 'blunder', side: 'bot', text: '봇이 나이트를 들이밀었지만 Bxd4로 그냥 잡혀요.' },
    { ply: 45, move: '23. Qh5', grade: 'miss', side: 'me', text: 'Rxf7이면 바로 이길 수 있었어요. 그래도 이점은 그대로예요.' },
    { ply: 60, move: '30...Kh8', grade: 'mistake', side: 'bot', text: '킹이 구석으로 가면서 메이트 그물에 걸렸어요.' },
  ],
};

/** 국면마다 백 승률(%). 보기 좋은 가짜 곡선 */
export const WIN = (() => {
  const pts = [];
  for (let i = 0; i <= 82; i++) {
    let w = 52 + Math.sin(i / 3) * 3;
    if (i > 15) w += 14;
    if (i > 20) w += 16;
    if (i > 45) w -= 6;
    if (i > 60) w += 14;
    if (i > 72) w = 99;
    pts.push(Math.max(1, Math.min(99, w + Math.sin(i * 1.7) * 2)));
  }
  return pts;
})();

/** 평가 그래프 SVG. 위가 백 유리. moments에 등급 색 점, cur에 세로선 */
export function graphSvg({ w = 400, h = 80, cur = null, dark = false, dots = true } = {}) {
  const n = WIN.length - 1;
  const xy = (i) => [(i / n) * w, h * (1 - WIN[i] / 100)];
  const line = WIN.map((_, i) => xy(i).map((v) => v.toFixed(1)).join(',')).join(' ');
  const area = `0,${h} ${line} ${w},${h}`;
  const bg = dark ? '#3a3a37' : '#2b2b2a';
  const fill = dark ? '#e9e9e6' : '#fff';
  const marks = dots
    ? REVIEW.moments
        .map((m) => {
          const [x, y] = xy(m.ply);
          return `<circle cx="${x}" cy="${y}" r="4" fill="var(--grade-${m.grade})" stroke="${fill}" stroke-width="1.5"/>`;
        })
        .join('')
    : '';
  const curLine = cur == null ? '' : `<line x1="${xy(cur)[0]}" x2="${xy(cur)[0]}" y1="0" y2="${h}" stroke="#e0a800" stroke-width="2"/>`;
  return `<svg class="graph" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" width="100%" height="${h}">
    <rect width="${w}" height="${h}" fill="${bg}"/>
    <polygon points="${area}" fill="${fill}"/>
    <line x1="0" x2="${w}" y1="${h / 2}" y2="${h / 2}" stroke="#888" stroke-width="1" stroke-dasharray="3 3" opacity=".6"/>
    ${curLine}${marks}
  </svg>`;
}

const ROLE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };
function captured(color) {
  const opp = color === 'white' ? 'black' : 'white';
  const lead = GAME.lead[color] > 0 ? `<span class="lead">+${GAME.lead[color]}</span>` : '';
  return `<span class="caps cg-wrap">${GAME.captured[color].map((p) => `<piece class="${ROLE[p]} ${opp}"></piece>`).join('')}</span>${lead}`;
}

/** 대국 중 패널(대국/분석 전환으로 본다): 코치 한 마디 + 기보 + 버튼 */
export function playPanelHtml() {
  const rows = movePairs()
    .map(
      ([n, w, b], i, arr) =>
        `<span class="n">${n}.</span><span>${w}</span><span class="${i === arr.length - 1 ? 'on' : ''}">${b}</span>`,
    )
    .join('');
  return `
    <div class="pp-coach">${coachPortrait()}<div class="pp-bubble"><b>${gradeIcon('best')} 최고의 수</b><p>c5로 d4 폰을 받쳤어요. 이제 백은 중앙을 뚫기 어려워요.</p></div></div>
    <div class="pp-cap">기보</div>
    <div class="pp-moves">${rows}</div>
    <div class="pp-tools">
      <button>무르기</button><button>힌트</button><button>뒤집기</button><button class="danger">기권</button>
    </div>`;
}

/**
 * 화면 뼈대를 그린다.
 * @param {{ variant: string, panel: () => string, afterPanel?: (el: HTMLElement) => void }} o
 */
export function mountStage({ variant, panel, afterPanel }) {
  document.body.classList.add('rv', `rv-${variant}`);
  document.body.insertAdjacentHTML(
    'afterbegin',
    `<div class="stage">
      <div class="tbl">
        <div class="strip top">${botPortrait(1200)}<span class="nm">봇 1200</span>${captured('black')}</div>
        <div class="evalv"><div class="fill" style="height:${WIN.at(-1)}%"></div><span>M</span></div>
        <div class="bd" data-bd></div>
        <div class="strip bottom">${avatarPortrait(null)}<span class="nm">나</span>${captured('white')}</div>
      </div>
      <aside class="panel" data-panel></aside>
    </div>
    <div class="mode" role="tablist">
      <button data-mode="play">대국 중</button><button data-mode="review" class="on">분석</button>
    </div>
    <div class="size" data-size></div>`,
  );
  Chessground(document.querySelector('[data-bd]'), {
    fen: GAME.fen,
    lastMove: GAME.lastMove,
    coordinates: true,
    viewOnly: true,
    drawable: { enabled: false },
  });
  const el = document.querySelector('[data-panel]');
  const show = (mode) => {
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    el.className = `panel ${mode === 'play' ? 'is-play' : 'is-review'}`;
    el.innerHTML = mode === 'play' ? playPanelHtml() : panel();
    if (mode === 'review') afterPanel?.(el);
  };
  document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => show(b.dataset.mode)));
  show('review');

  // 지금 앱의 보드 크기와 비교
  const sizeEl = document.querySelector('[data-size]');
  const measure = () => {
    const now = Math.round(Math.max(260, Math.min(innerHeight - 290, innerWidth - 480, 760)));
    const mine = Math.round(document.querySelector('[data-bd]').getBoundingClientRect().width);
    sizeEl.textContent = `보드 ${mine}px · 지금 앱 ${now}px`;
  };
  addEventListener('resize', measure);
  requestAnimationFrame(measure);
  mockSwitcher(variant);
}

function mockSwitcher(current) {
  const nav = document.createElement('nav');
  nav.className = 'switch';
  nav.innerHTML =
    `<a href="./index.html">목록</a>` +
    ['a', 'b', 'c'].map((k) => `<a href="./review-${k}.html" class="${k === current ? 'on' : ''}">${k.toUpperCase()}</a>`).join('');
  document.body.append(nav);
}
