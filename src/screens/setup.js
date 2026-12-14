import { navigate } from '../router.js';
import { botPortrait, coachPortrait } from '../ui/portrait.js';
import { coachFor } from '../coach/coaches.js';
import { getPref, setPref } from '../prefs.js';
import { startGame } from '../game-start.js';
import { BOT_LEVELS } from '../bot/levels.js';

const LEVEL_NAMES = { 400: '입문', 800: '초급', 1200: '중급', 1600: '중상급', 2000: '고급', 2400: '마스터' };
const TITLE = { bot: '봇과 플레이', coach: '코치와 플레이' };
const COLOR_CHOICES = [
  ['white', '백', '<span class="cg-wrap"><piece class="king white"></piece></span>'],
  ['random', '랜덤', '<span class="rand">?</span>'],
  ['black', '흑', '<span class="cg-wrap"><piece class="king black"></piece></span>'],
];

export function mount(container, { mode }) {
  // 로컬은 홈에서 바로 시작한다. 봇·코치는 색과 상대 레이팅을 고른다(설정은 함께 기억)
  if (!TITLE[mode]) {
    navigate('#/');
    return;
  }
  const root = document.createElement('main');
  root.className = 'setup';
  root.innerHTML = `
    <div class="setup-inner">
      <h1>${TITLE[mode]}</h1>
      <section>
        <h2 class="setup-label" id="setup-color">내 색</h2>
        <div class="option-row colors" role="radiogroup" aria-labelledby="setup-color" data-colors></div>
      </section>
      <section>
        <h2 class="setup-label" id="setup-level">${mode === 'coach' ? '코치' : '봇 레이팅'}</h2>
        <div class="option-row levels" role="radiogroup" aria-labelledby="setup-level" data-levels></div>
      </section>
      <button type="button" class="setup-start" data-start>시작</button>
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
    BOT_LEVELS.map((l) => levelOption(mode, l.elo)),
    elo,
    (v) => {
      elo = v;
      setPref('botElo', v);
    },
  );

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
}

/** 레벨 선택지: 봇은 기물 초상화와 레이팅, 코치는 모노그램 초상화와 이름 */
function levelOption(mode, elo) {
  if (mode === 'coach') {
    const name = coachFor(elo).name;
    return {
      value: elo,
      label: `${name} 코치 ${elo} ${LEVEL_NAMES[elo]}`,
      html: `${coachPortrait(elo)}<strong class="option-name">${name}</strong><small>${elo} · ${LEVEL_NAMES[elo]}</small>`,
    };
  }
  return {
    value: elo,
    label: `${elo} ${LEVEL_NAMES[elo]}`,
    html: `${botPortrait(elo)}<strong>${elo}</strong><small>${LEVEL_NAMES[elo]}</small>`,
  };
}

/**
 * 버튼으로 된 라디오 그룹. 방향키로도 고를 수 있다.
 * @param {HTMLElement} el
 * @param {Array<{ value: any, label: string, html: string }>} options
 */
function radioGroup(el, options, selected, onChange) {
  const buttons = options.map((o) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'option';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-label', o.label);
    b.title = o.label;
    b.innerHTML = o.html;
    b.addEventListener('click', () => select(o.value));
    el.append(b);
    return b;
  });

  function mark() {
    options.forEach((o, i) => {
      const on = o.value === selected;
      buttons[i].setAttribute('aria-checked', String(on));
      buttons[i].tabIndex = on ? 0 : -1;
    });
  }

  function select(value, focus = false) {
    const changed = value !== selected;
    selected = value;
    mark();
    if (focus) buttons[options.findIndex((o) => o.value === value)].focus();
    if (changed) onChange(value);
  }

  el.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = options.findIndex((o) => o.value === selected);
    select(options[(i + step + options.length) % options.length].value, true);
  });

  mark();
}
