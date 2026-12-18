import { getPref, setPref } from '../prefs.js';
import { listGames, importGames, deleteAllGames } from '../storage/games-repo.js';
import { exportPgns, parsePgns } from '../core/pgn.js';
import { confirmDialog, alertDialog } from './dialog.js';
import { downloadText, datedFilename } from './download.js';
import { BOARD_THEMES, applyBoardTheme } from './board-themes.js';
import { HOME_BACKGROUNDS, homeBackground } from './home-backgrounds.js';
import { refreshBackdrop } from './app-backdrop.js';
import { playMoveSound } from './sound.js';

const SWITCHES = {
  play: [
    ['moveSound', '착수 소리'],
    ['autoQueen', '폰 승격 시 퀸 자동 선택'],
  ],
  eval: [
    ['showEvalBarBot', '봇 대전'],
    ['showEvalBarCoach', '코치 대전'],
    ['showEvalBar', '로컬 대전·복기'],
  ],
};

/**
 * 설정: 홈 배경, 보드 색, 좌표, 착수 소리, 퀸 자동 승격, 형세 막대 기본값. 프로필 페이지 안에 그린다.
 * 데이터(PGN 가져오기·내보내기·전체 삭제)는 mountDataPanel이 따로 그린다.
 * @param {HTMLElement} host
 */
export function mountSettingsPanel(host) {
  const root = document.createElement('div');
  root.className = 'settings';
  root.innerHTML = `
      <section>
        <h3>홈</h3>
        <div class="pf-card"><div class="set-row set-row-wrap"><span>배경</span><div class="bg-choices" role="radiogroup" aria-label="홈 배경" data-bgs></div></div></div>
      </section>
      <section>
        <h3>보드</h3>
        <div class="pf-card">
          <div class="set-row"><span>보드 색</span><div class="swatches" role="radiogroup" aria-label="보드 색" data-themes></div></div>
          <div data-board-switches></div>
        </div>
      </section>
      <section>
        <h3>플레이</h3>
        <div class="pf-card" data-play-switches></div>
      </section>
      <section>
        <h3>형세 막대 기본값</h3>
        <div class="pf-card" data-eval-switches></div>
      </section>
`;
  host.append(root);
  const $ = (sel) => root.querySelector(sel);

  // ----- 보드 색 -----
  function renderThemes() {
    const current = getPref('boardTheme');
    const wrap = $('[data-themes]');
    wrap.replaceChildren();
    for (const t of BOARD_THEMES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(t.id === current));
      b.setAttribute('aria-label', t.name);
      b.title = t.name;
      b.style.setProperty('--l', t.light);
      b.style.setProperty('--d', t.dark);
      b.addEventListener('click', () => {
        setPref('boardTheme', t.id);
        applyBoardTheme(t.id);
        renderThemes();
      });
      wrap.append(b);
    }
  }

  // ----- 홈 배경: 미리보기와 이름. 고르면 이 화면 뒤 배경도 바로 바뀐다 -----
  function renderBgs() {
    const current = homeBackground(getPref('homeBg')).id;
    const wrap = $('[data-bgs]');
    wrap.replaceChildren();
    for (const bg of HOME_BACKGROUNDS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'bg-choice';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(bg.id === current));
      b.innerHTML = '<span class="bg-swatch"></span><span class="bg-name"></span>';
      b.firstChild.style.background = bg.swatch;
      b.lastChild.textContent = bg.name;
      b.addEventListener('click', () => {
        setPref('homeBg', bg.id);
        refreshBackdrop();
        renderBgs();
      });
      wrap.append(b);
    }
  }

  // ----- 켜고 끄는 항목 -----
  function switchRow(pref, label) {
    const row = document.createElement('label');
    row.className = 'set-row';
    row.innerHTML = `<span></span><button type="button" role="switch" class="switch"><span class="sr-only"></span></button>`;
    row.querySelector('span').textContent = label;
    const btn = row.querySelector('button');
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
    return row;
  }
  $('[data-board-switches]').append(switchRow('showCoords', '좌표 표시'));
  $('[data-play-switches]').append(...SWITCHES.play.map(([p, l]) => switchRow(p, l)));
  $('[data-eval-switches]').append(...SWITCHES.eval.map(([p, l]) => switchRow(p, l)));

  renderThemes();
  renderBgs();
}

/**
 * 데이터: PGN 가져오기, 모두 내보내기, 기록 전체 삭제. 줄마다 왼쪽 이름, 오른쪽 작은 동작 글자.
 * @param {HTMLElement} host
 */
export function mountDataPanel(host) {
  const root = document.createElement('div');
  root.className = 'settings data-panel pf-card';
  root.innerHTML = `
      <button type="button" class="set-row" data-import><span>PGN 가져오기</span><span class="set-act">파일 고르기</span></button>
      <button type="button" class="set-row" data-export><span>모두 내보내기</span><span class="set-act">PGN 받기</span></button>
      <button type="button" class="set-row" data-clear><span>기록 전체 삭제</span><span class="set-act danger">삭제</span></button>
      <input type="file" accept=".pgn,text/plain" multiple hidden data-file>`;
  host.append(root);
  const $ = (sel) => root.querySelector(sel);

  $('[data-import]').addEventListener('click', () => $('[data-file]').click());
  $('[data-file]').addEventListener('change', async (e) => {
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

  $('[data-export]').addEventListener('click', async () => {
    const games = await listGames();
    if (!games.length) return alertDialog({ title: '내보낼 게임이 없어요' });
    // 오래된 게임부터 쓰면 파일을 읽을 때 시간 순서가 자연스럽다
    downloadText(datedFilename('chess-games'), exportPgns(games.reverse()));
  });

  $('[data-clear]').addEventListener('click', async () => {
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
