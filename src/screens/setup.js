import { navigate } from '../router.js';
import { getPref, setPref } from '../prefs.js';
import { startGame } from '../game-start.js';
import { BOT_LEVELS } from '../bot/levels.js';
import { radioGroup } from '../ui/radio-group.js';
import { mountTimeList, mountTimeRow, openTimeSheet } from '../ui/time-picker.js';
import { cleanTime } from '../core/time-control.js';
import { refractGlassAll } from '../ui/glass-refraction.js';
import { COLOR_TILES } from '../ui/color-tiles.js';
import { botFor } from '../bot/bots.js';
import { botPortrait } from '../ui/portrait.js';
import { icon } from '../ui/icons.js';
import { getStars, STAR_POT } from '../stars.js';

// 봇 목록은 두 명씩 수준별로 묶는다(제목이 들어갈 자리: 몇 번째 봇 앞인지)
const BOT_GROUPS = [{ at: 0, title: '입문' }, { at: 2, title: '중급' }, { at: 4, title: '고급' }];
const LEVEL_NAMES = { 400: '입문', 800: '초급', 1200: '중급', 1600: '중상급', 2000: '고급', 2400: '마스터' };
const TITLE = { local: '둘이서 플레이', bot: '봇과 플레이', coach: '코치와 플레이' };
// 시계를 쓰는 모드와 고른 시간을 기억하는 설정 이름(코치전은 시계 없이)
const TIME_PREF = { local: 'timeLocal', bot: 'timeBot' };
// 홈 회전판과 같은 기물·바라보는 방향
const STAGE = { local: { pieces: ['pawn'], face: 0.2 }, bot: { pieces: ['knight'], face: Math.PI + 0.45 }, coach: { pieces: ['bishop'], face: 0.4 } };

/** 봇전 스타 안내: 보유 스타와 버는 법 한 줄 */
function starNote() {
  return `<p class="setup-stars"><span class="star-count" aria-label="보유 스타 ${getStars()}개">${icon('starFill', 16)}<b>${getStars()}</b></span><span>힌트 없이 이기면 스타 ${STAR_POT}개, 힌트를 쓸 때마다 1개씩 줄어요. 스타로 테마를 살 수 있어요.</span></p>`;
}

export function mount(container, { mode }) {
  // 로컬은 시간만, 봇은 색·시간·상대, 코치는 색과 레이팅을 고른다(고른 것은 기억한다)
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
      ${mode === 'bot' ? starNote() : ''}
      ${mode === 'local' ? '<section><div class="time-panel glass" data-time-list></div></section>' : `<section>
        <div class="color-split" role="radiogroup" aria-label="내 색" data-colors></div>
      </section>
      ${mode === 'bot' ? '<section><div class="glass" data-time-row></div></section>' : ''}
      <section>
        <h2 class="setup-label" id="setup-level">${mode === 'coach' ? '코치 레이팅' : '상대'}</h2>
        <div class="${mode === 'bot' ? 'bot-list' : 'option-row levels'}" role="radiogroup" aria-labelledby="setup-level" data-levels></div>
      </section>`}
      <button type="button" class="btn btn-primary btn-wide" data-start>시작</button>
    </div>`;
  container.append(root);

  let color = getPref('botColor');
  let elo = getPref('botElo');
  if (!BOT_LEVELS.some((l) => l.elo === elo)) elo = 800;
  let time = TIME_PREF[mode] ? cleanTime(getPref(TIME_PREF[mode])) : null;
  const setTime = (t) => {
    time = t;
    setPref(TIME_PREF[mode], t);
  };

  let glassEls;
  if (mode === 'local') {
    const el = root.querySelector('[data-time-list]');
    const inner = document.createElement('div');
    inner.className = 'time-scroll';
    el.append(inner);
    const list = mountTimeList(inner, {
      time,
      onChange: setTime,
      onCustom: async () => {
        const t = await openTimeSheet(time, { custom: true });
        if (t === undefined) return;
        setTime(t);
        list.set(t);
      },
    });
    // 고른 줄이 보이게(목록만 움직인다. scrollIntoView는 페이지까지 움직인다)
    const on = inner.querySelector('[aria-checked="true"]');
    if (on) inner.scrollTop = on.offsetTop - inner.clientHeight / 2 + on.offsetHeight / 2;
    glassEls = [el];
  } else glassEls = mountOpponent();

  /** 봇·코치: 색, (봇이면 시간), 상대. @returns 유리를 걸 카드들 */
  function mountOpponent() {
    radioGroup(
      root.querySelector('[data-colors]'),
      COLOR_TILES,
      color,
      (v) => {
        color = v;
        setPref('botColor', v);
      },
    );
    const levels = root.querySelector('[data-levels]');
    radioGroup(
      levels,
      BOT_LEVELS.map((l) => levelOption(l.elo, mode)),
      elo,
      (v) => {
        elo = v;
        setPref('botElo', v);
      },
    );

    // 봇: 수준 제목을 해당 봇 줄 앞에 끼운다
    if (mode === 'bot') {
      const rows = [...levels.children];
      for (const g of BOT_GROUPS) {
        const h = document.createElement('h3');
        h.className = 'bot-group';
        h.textContent = g.title;
        levels.insertBefore(h, rows[g.at]);
      }
    }

    const row = root.querySelector('[data-time-row]');
    if (row) mountTimeRow(row, { time, onChange: setTime });
    return [levels, row].filter(Boolean);
  }

  // 카드는 리퀴드 글라스
  const tileGlass = refractGlassAll(glassEls);

  const btn = root.querySelector('[data-start]');
  btn.addEventListener('click', async () => {
    const myColor = color === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : color;
    btn.disabled = true;
    try {
      const id = await startGame(mode === 'local' ? { mode, time } : { mode, myColor, botElo: elo, time });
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

/** 레벨 선택지. 봇은 한 줄에 얼굴·캐릭터 이름·레이팅(고른 줄엔 체크), 코치는 레이팅 아래 수준 이름(코치는 한 명) */
function levelOption(elo, mode) {
  if (mode === 'bot') {
    const { name } = botFor(elo);
    return {
      value: elo,
      label: `${name} ${elo}`,
      html: `${botPortrait(elo)}<span class="bot-name">${name}</span><span class="bot-elo">${elo}</span><span class="bot-tick">${icon('check', 18)}</span>`,
    };
  }
  const sub = LEVEL_NAMES[elo];
  return {
    value: elo,
    label: `${elo} ${sub}`,
    html: `<strong>${elo}</strong><small>${sub}</small>`,
  };
}
