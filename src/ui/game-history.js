import { listGames } from '../storage/games-repo.js';
import { go } from '../router.js';
import { gamePortrait } from './portrait.js';
import { matchLabel, shortOutcome, formatDateTime, TERMINATION_LABEL } from './labels.js';

/** 진행 중인 게임(하나뿐이다, game-start.js)이 먼저, 그다음 최신순. 원본은 그대로 둔다 */
export function sortHistory(games) {
  return [...games].sort(
    (a, b) => (b.status === 'ongoing') - (a.status === 'ongoing') || String(b.createdAt).localeCompare(String(a.createdAt)),
  );
}

/**
 * 대전 기록 목록(상대 초상화·상대 이름·결과). 진행 중인 행은 '두는 중'이고 누르면 대국으로,
 * 끝난 행은 복기로 간다. 'games-changed'를 받으면 다시 그린다.
 * @param {HTMLElement} host
 * @returns {() => void} 해제
 */
export function mountGameHistory(host) {
  const ul = document.createElement('ul');
  ul.className = 'history';
  host.append(ul);

  // 이동은 go()로: 대전 중이면 저장 여부를 먼저 묻는다
  ul.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    go(a.getAttribute('href'));
  });

  function render(games) {
    ul.replaceChildren();
    if (!games.length) {
      const li = document.createElement('li');
      li.className = 'history-empty';
      li.textContent = '아직 둔 게임이 없어요.';
      ul.append(li);
    }
    for (const g of games) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.className = 'history-row';
      a.href = g.status === 'ongoing' ? `#/game/${g.id}` : `#/review/${g.id}`;
      const out = shortOutcome(g);
      a.innerHTML = `${gamePortrait(g)}<span class="history-match"></span><span class="history-result ${out.tone}"></span>`;
      a.querySelector('.history-match').textContent = matchLabel(g);
      a.querySelector('.history-result').textContent = out.text;
      a.title = `${formatDateTime(g.createdAt)}${g.termination ? ` · ${TERMINATION_LABEL[g.termination]}` : ''}`;
      li.append(a);
      ul.append(li);
    }
  }

  let alive = true;
  let timer = null;
  async function refresh() {
    let games = [];
    try {
      games = await listGames();
    } catch (err) {
      console.error('기록을 불러오지 못했어요', err);
    }
    if (alive) render(sortHistory(games));
  }
  // 수마다 저장되므로 몰아서 한 번에 갱신한다
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(refresh, 150);
  };
  window.addEventListener('games-changed', schedule);
  refresh();

  return () => {
    alive = false;
    clearTimeout(timer);
    window.removeEventListener('games-changed', schedule);
    ul.remove();
  };
}
