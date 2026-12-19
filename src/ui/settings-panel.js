import { getPref, setPref } from '../prefs.js';
import { listGames, importGames, deleteAllGames } from '../storage/games-repo.js';
import { exportPgns, parsePgns } from '../core/pgn.js';
import { confirmDialog, alertDialog } from './dialog.js';
import { downloadText, datedFilename } from './download.js';
import { BOARD_THEMES, applyBoardTheme, boardSwatchBackground } from './board-themes.js';
import { HOME_BACKGROUNDS, homeBackground } from './home-backgrounds.js';
import { refreshBackdrop } from './app-backdrop.js';
import { playMoveSound } from './sound.js';
import { icon } from './icons.js';
import { Chessground } from 'chessground';

const chev = `<span class="pf-chev">${icon('next', 18)}</span>`;
const boardSwatch = (t, cls = 'pf-swatch') => `<i class="${cls}" style='background:${boardSwatchBackground(t)}'></i>`;
const currentBoard = () => BOARD_THEMES.find((t) => t.id === getPref('boardTheme')) ?? BOARD_THEMES[0];

/** 줄 하나: 왼쪽 선 아이콘, 이름, 오른쪽 내용 */
function row(tag, iconName, label, end = '') {
  const el = document.createElement(tag);
  el.className = 'pf-row';
  el.innerHTML = `<span class="pf-ic">${icon(iconName)}</span><span class="pf-label"></span>${end}`;
  el.querySelector('.pf-label').textContent = label;
  return el;
}

/**
 * 설정 카드: 배경 테마 ›, 보드 테마 ›(각각 하위 화면), 좌표 표시·착수 소리 스위치.
 * @param {HTMLElement} host
 */
export function mountSettingsCard(host) {
  const bg = homeBackground(getPref('homeBg'));
  const theme = currentBoard();

  const bgRow = row('a', 'palette', '배경 테마', `<span class="pf-val"><i class="pf-swatch"></i><span></span></span>${chev}`);
  bgRow.href = '#/profile/background';
  bgRow.querySelector('.pf-swatch').style.background = bg.swatch; // url()이 들어 있어 style 속성 대신 DOM으로
  bgRow.querySelector('.pf-val span').textContent = bg.name;

  const boardRow = row('a', 'board', '보드 테마', `<span class="pf-val">${boardSwatch(theme)}<span></span></span>${chev}`);
  boardRow.href = '#/profile/board';
  boardRow.querySelector('.pf-val span').textContent = theme.name;

  host.append(bgRow, boardRow, switchRow('showCoords', 'coords', '좌표 표시'), switchRow('moveSound', 'sound', '착수 소리'));
}

function switchRow(pref, iconName, label) {
  const el = row('label', iconName, label, '<button type="button" role="switch" class="switch"><span class="sr-only"></span></button>');
  const btn = el.querySelector('button');
  btn.setAttribute('aria-label', label);
  const paint = () => {
    const on = Boolean(getPref(pref));
    btn.setAttribute('aria-checked', String(on));
    btn.firstChild.textContent = on ? '켜짐' : '꺼짐'; // 보이는 건 토글 모양, 읽어 주는 건 글자
  };
  btn.addEventListener('click', () => {
    setPref(pref, !getPref(pref));
    paint();
    if (pref === 'moveSound' && getPref(pref)) playMoveSound(); // 켤 때 한 번 들려준다
  });
  paint();
  return el;
}

/**
 * 테마 고르기 하위 화면의 목록: 미리보기·이름, 고른 줄에 체크. 누르면 바로 바뀐다.
 * @param {HTMLElement} host
 * @param {'background' | 'board'} kind
 */
export function mountThemeList(host, kind) {
  if (kind === 'board') return mountBoardPicker(host);
  const isBg = kind === 'background';
  const items = isBg ? HOME_BACKGROUNDS : BOARD_THEMES;
  const current = () => (isBg ? homeBackground(getPref('homeBg')).id : currentBoard().id);
  host.setAttribute('role', 'radiogroup');
  host.setAttribute('aria-label', isBg ? '배경 테마' : '보드 테마');
  function render() {
    host.replaceChildren();
    for (const it of items) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pf-row';
      b.setAttribute('role', 'radio');
      const on = it.id === current();
      b.setAttribute('aria-checked', String(on));
      b.innerHTML = `${isBg ? '<i class="pf-swatch big"></i>' : boardSwatch(it, 'pf-swatch big')}<span class="pf-label"></span><span class="pf-check">${on ? icon('check', 20) : ''}</span>`;
      if (isBg) b.querySelector('.pf-swatch').style.background = it.swatch;
      b.querySelector('.pf-label').textContent = it.name;
      b.addEventListener('click', () => {
        if (isBg) {
          setPref('homeBg', it.id);
          refreshBackdrop(); // 이 화면 뒤 배경도 바로 바뀐다
        } else {
          setPref('boardTheme', it.id);
          applyBoardTheme(it.id);
        }
        render();
      });
      host.append(b);
    }
  }
  render();
}

/**
 * 데이터 카드: PGN 가져오기, 모두 내보내기, 기록 전체 삭제.
 * @param {HTMLElement} host
 */
export function mountDataCard(host) {
  const imp = row('button', 'download', 'PGN 가져오기', chev);
  const exp = row('button', 'upload', '모두 내보내기', chev);
  const clear = row('button', 'trash', '기록 전체 삭제');
  clear.classList.add('danger');
  for (const b of [imp, exp, clear]) b.type = 'button';
  const file = document.createElement('input');
  Object.assign(file, { type: 'file', accept: '.pgn,text/plain', multiple: true, hidden: true });
  host.append(imp, exp, clear, file);

  imp.addEventListener('click', () => file.click());
  file.addEventListener('change', async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    if (!files.length) return;
    let records = [];
    let failed = 0;
    for (const f of files) {
      const r = parsePgns(await f.text());
      records = records.concat(r.records);
      failed += r.failed;
    }
    const { added, skipped } = await importGames(records);
    const parts = [`${added}개를 가져왔어요.`];
    if (skipped) parts.push(`이미 있는 ${skipped}개는 건너뛰었어요.`);
    if (failed) parts.push(`읽지 못한 게임 ${failed}개가 있어요.`);
    await alertDialog({ title: 'PGN 가져오기', message: parts.join(' ') });
  });

  exp.addEventListener('click', async () => {
    const games = await listGames();
    if (!games.length) return alertDialog({ title: '내보낼 게임이 없어요' });
    // 오래된 게임부터 쓰면 파일을 읽을 때 시간 순서가 자연스럽다
    downloadText(datedFilename('chess-games'), exportPgns(games.reverse()));
  });

  clear.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: '기록을 모두 삭제할까요?',
      message: '진행 중인 게임을 포함해 모든 게임이 지워지고, 되돌릴 수 없어요.',
      okText: '모두 삭제',
    });
    if (!ok) return;
    await deleteAllGames();
    await alertDialog({ title: '기록을 모두 삭제했어요' });
  });
}

// 보드 미리보기 국면: 기물이 섞인 중반(흑 기물이 어두운 칸에서 잘 보이는지도 보이게), 마지막 수 표시
const PREVIEW_FEN = 'r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2QK2R w KQ - 0 8';
const PREVIEW_LAST = ['c7', 'c5'];

/**
 * 보드 테마 하위 화면: 위에 실제 보드 미리보기(대국판과 같은 그림), 아래 단색·질감 칩 두 줄을 옆으로 넘기며 고른다.
 * 칩을 누르면 설정이 바로 바뀌고 미리보기도 같은 CSS 변수(--board-bg)로 따라 바뀐다.
 * @returns {() => void} 화면을 떠날 때 부르는 정리 함수
 */
function mountBoardPicker(host) {
  host.classList.add('board-picker');
  host.innerHTML = `
    <div class="bp-board board" data-board></div>
    <p class="bp-name" data-name></p>
    ${[BOARD_THEMES.filter((t) => !t.image), BOARD_THEMES.filter((t) => t.image)]
      .map((list) => `<div class="bp-chips" role="radiogroup" aria-label="보드 테마">${list.map((t) => `<button type="button" class="bp-chip" role="radio" data-id="${t.id}" aria-label="${t.name}">${boardSwatch(t, 'bp-sw')}<span></span></button>`).join('')}</div>`)
      .join('')}`;
  host.querySelectorAll('.bp-chip').forEach((b) => {
    b.querySelector('span').textContent = BOARD_THEMES.find((t) => t.id === b.dataset.id).name;
    b.addEventListener('click', () => {
      setPref('boardTheme', b.dataset.id);
      applyBoardTheme(b.dataset.id);
      paint();
    });
  });
  const cg = Chessground(host.querySelector('[data-board]'), {
    fen: PREVIEW_FEN,
    viewOnly: true,
    coordinates: Boolean(getPref('showCoords')),
    lastMove: PREVIEW_LAST,
    animation: { enabled: false },
  });
  function paint() {
    const id = currentBoard().id;
    host.querySelector('[data-name]').textContent = currentBoard().name;
    host.querySelectorAll('.bp-chip').forEach((b) => {
      const on = b.dataset.id === id;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    });
  }
  // 방향키로 옆 칩(두 줄을 이어서)
  host.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step || !e.target.closest('.bp-chip')) return;
    e.preventDefault();
    const chips = [...host.querySelectorAll('.bp-chip')];
    const next = chips[(chips.indexOf(e.target.closest('.bp-chip')) + step + chips.length) % chips.length];
    next.click();
    next.focus();
    next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  paint();
  host.querySelector('.bp-chip[aria-checked="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  return () => cg.destroy();
}
