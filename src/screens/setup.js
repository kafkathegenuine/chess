import { navigate } from '../router.js';
import { getPref, setPref } from '../prefs.js';
import { startGame } from '../game-start.js';
import { BOT_LEVELS } from '../bot/levels.js';
import { radioGroup } from '../ui/radio-group.js';
import { refractGlassAll } from '../ui/glass-refraction.js';

const LEVEL_NAMES = { 400: '입문', 800: '초급', 1200: '중급', 1600: '중상급', 2000: '고급', 2400: '마스터' };
const TITLE = { bot: '봇과 플레이', coach: '코치와 플레이' };
// 홈 회전판과 같은 기물·바라보는 방향
const STAGE = { bot: { pieces: ['knight'], face: Math.PI + 0.45 }, coach: { pieces: ['bishop'], face: 0.4 } };
// 내 색: 흰 퀸 · 검은 퀸 · 물음표(무작위). 글자 대신 기물 그림(보드와 같은 기물 세트)
const queen = (c) => `<span class="cg-wrap queen-ico" aria-hidden="true"><piece class="queen ${c}"></piece></span>`;
const COLOR_CHOICES = [
  ['white', '백', queen('white')],
  ['black', '흑', queen('black')],
  ['random', '무작위', '<span class="random-ico" aria-hidden="true">?</span>'],
];

export function mount(container, { mode }) {
  // 로컬은 홈에서 바로 시작한다. 봇·코치는 색과 상대 레이팅을 고른다(설정은 함께 기억)
  if (!TITLE[mode]) {
    navigate('#/');
    return;
  }
  const root = document.createElement('main');
  root.className = `setup setup-${mode}`;
  root.innerHTML = `
    <div class="setup-stage" data-stage aria-hidden="true"></div>
    <div class="setup-inner">
      <h1>${TITLE[mode]}</h1>
      <section>
        <div class="option-row colors queens" role="radiogroup" aria-label="내 색" data-colors></div>
      </section>
      <section>
        <h2 class="setup-label" id="setup-level">${mode === 'coach' ? '코치 레이팅' : '봇 레이팅'}</h2>
        <div class="option-row levels" role="radiogroup" aria-labelledby="setup-level" data-levels></div>
      </section>
      <button type="button" class="btn btn-primary btn-wide" data-start>시작</button>
    </div>`;
  container.append(root);

  let color = getPref('botColor');
  let elo = getPref('botElo');
  if (!BOT_LEVELS.some((l) => l.elo === elo)) elo = 800;

  radioGroup(
    root.querySelector('[data-colors]'),
    COLOR_CHOICES.map(([value, label, html]) => ({ value, label, html })),
    color,
    (v) => {
      color = v;
      setPref('botColor', v);
    },
  );
  radioGroup(
    root.querySelector('[data-levels]'),
    BOT_LEVELS.map((l) => levelOption(l.elo)),
    elo,
    (v) => {
      elo = v;
      setPref('botElo', v);
    },
  );

  // 색 타일 셋과 레이팅 묶음 카드는 리퀴드 글라스
  const tileGlass = refractGlassAll([...root.querySelectorAll('[data-colors] .option'), root.querySelector('[data-levels]')]);

  const btn = root.querySelector('[data-start]');
  btn.addEventListener('click', async () => {
    const myColor = color === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : color;
    btn.disabled = true;
    try {
      const id = await startGame({ mode, myColor, botElo: elo });
      if (id) navigate(`#/game/${id}`);
    } finally {
      btn.disabled = false;
    }
  });

  // 3D 기물: 안 되거나 못 불러오면 자리만 비워 둔다
  let stage = null;
  let left = false;
  import('../home3d/single.js')
    .then(({ mountPiece }) => mountPiece(root.querySelector('[data-stage]'), STAGE[mode]))
    .then((s) => (left ? s.destroy() : (stage = s)))
    .catch(() => {});
  return () => {
    left = true;
    tileGlass.destroy();
    stage?.destroy();
  };
}

/** 레벨 선택지: 레이팅과 수준 이름(코치는 한 명이라 레이팅만 고른다) */
function levelOption(elo) {
  return {
    value: elo,
    label: `${elo} ${LEVEL_NAMES[elo]}`,
    html: `<strong>${elo}</strong><small>${LEVEL_NAMES[elo]}</small>`,
  };
}
