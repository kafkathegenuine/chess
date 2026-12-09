import { listGames, deleteGame, importGames } from '../storage/games-repo.js';
import { exportPgns, parsePgns } from '../core/pgn.js';
import { confirmDialog, alertDialog } from '../ui/dialog.js';
import { downloadText, datedFilename } from '../ui/download.js';
import { createMenu } from '../ui/menu.js';
import { icon, iconButton } from '../ui/icons.js';
import { TERMINATION_LABEL, resultTitle, myOutcome, formatDateTime, moveCountLabel } from '../ui/labels.js';

/** 목록에 보일 상대: "봇 1600", "로컬 플레이" */
function whoLabel(g) {
  if (g.mode === 'bot') return `봇 ${g.botElo ?? ''}`.trim();
  if (g.mode === 'coach') return `봇 ${g.botElo ?? ''} (코치)`;
  if (g.mode === 'local') return '로컬 플레이';
  return '가져온 게임';
}

export function mount(container) {
  const root = document.createElement('main');
  root.className = 'history';
  root.innerHTML = `
    <a class="icon-btn top-back" href="#/" title="홈" aria-label="홈">${icon('back')}</a>
    <div class="history-inner">
      <div class="history-head">
        <h1>대전기록</h1>
        <div data-menu></div>
        <input type="file" accept=".pgn,text/plain" multiple hidden data-import>
      </div>
      <div data-list></div>
    </div>`;
  container.append(root);

  let disposed = false;
  let games = [];
  const fileInput = root.querySelector('[data-import]');

  const menu = createMenu(
    root.querySelector('[data-menu]'),
    () => [
      { label: 'PGN 가져오기', icon: 'upload', onSelect: () => fileInput.click() },
      { label: '모두 내보내기', icon: 'download', disabled: games.length === 0, onSelect: exportAll },
    ],
    { placement: 'down' },
  );

  async function refresh() {
    games = await listGames();
    if (!disposed) renderList();
  }

  function renderList() {
    const list = root.querySelector('[data-list]');
    list.replaceChildren();
    if (!games.length) {
      list.innerHTML = `<p class="empty">아직 둔 게임이 없어요.</p>`;
      return;
    }
    const ul = document.createElement('ul');
    ul.className = 'game-list';
    for (const g of games) ul.append(row(g));
    list.append(ul);
  }

  function row(g) {
    const li = document.createElement('li');
    const outcome = myOutcome(g);
    const a = document.createElement('a');
    a.className = 'game-row';
    a.href = g.status === 'ongoing' ? `#/game/${g.id}` : `#/review/${g.id}`;
    a.innerHTML = `<span class="game-outcome"></span><span class="game-who"><span data-who></span><span class="game-meta"></span></span><span class="game-plies"></span>`;

    const out = a.querySelector('.game-outcome');
    out.textContent = outcome ?? resultTitle(g);
    if (outcome === '승리') out.classList.add('win');
    if (outcome === '패배') out.classList.add('loss');
    if (g.status === 'ongoing') out.classList.add('ongoing');
    a.querySelector('[data-who]').textContent = whoLabel(g);
    const term = g.termination ? `, ${TERMINATION_LABEL[g.termination]}` : '';
    a.querySelector('.game-meta').textContent = `${formatDateTime(g.createdAt)}${term}`;
    a.querySelector('.game-plies').textContent = moveCountLabel(g.evals.length - 1);

    const holder = document.createElement('div');
    holder.innerHTML = iconButton('close', '삭제');
    const del = holder.firstElementChild;
    del.classList.add('delete');
    del.setAttribute('aria-label', `${formatDateTime(g.createdAt)} ${whoLabel(g)} 게임 삭제`);
    del.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: '이 게임을 삭제할까요?',
        message: '삭제하면 되돌릴 수 없어요.',
        okText: '삭제',
      });
      if (!ok) return;
      await deleteGame(g.id);
      await refresh();
    });

    li.append(a, del);
    return li;
  }

  function exportAll() {
    // 오래된 게임부터 쓰면 파일을 읽을 때 시간 순서가 자연스럽다
    downloadText(datedFilename('chess-games'), exportPgns([...games].reverse()));
  }

  fileInput.addEventListener('change', async (e) => {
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
    await refresh();
  });

  refresh().catch((err) => {
    console.error(err);
    root.querySelector('[data-list]').innerHTML = `<p class="empty">기록을 불러오지 못했어요.</p>`;
  });

  return () => {
    disposed = true;
    menu.destroy();
  };
}
