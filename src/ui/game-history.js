import { listGames } from '../storage/games-repo.js';
import { go } from '../router.js';
import { gamePortrait } from './portrait.js';
import { matchLabel, shortOutcome, formatDateTime, TERMINATION_LABEL, moveCountLabel } from './labels.js';

/** 처음 보이는 기록 수. 넘으면 '모두 보기'로 펼친다 */
export const HISTORY_PREVIEW = 7;

/** 기록 한 줄 아래 작은 글씨: "2026.12.09 14:05 · 체크메이트 · 31수" (끝난 방식이 없으면 그 칸은 뺀다) */
export function historyMeta(g) {
  const plies = Math.max(0, (g.evals?.length ?? 1) - 1);
  const end = g.termination ? TERMINATION_LABEL[g.termination] : '';
  return [formatDateTime(g.createdAt), end, moveCountLabel(plies)].filter(Boolean).join(' · ');
}

/** 진행 중인 게임(하나뿐이다, game-start.js)이 먼저, 그다음 최신순. 원본은 그대로 둔다 */
export function sortHistory(games) {
  return [...games].sort(
    (a, b) => (b.status === 'ongoing') - (a.status === 'ongoing') || String(b.createdAt).localeCompare(String(a.createdAt)),
  );
}

/**
 * 대전 기록 목록(상대 초상화·상대 이름과 그 아래 날짜·끝난 방식·수·결과). 진행 중인 행은 '두는 중'이고
 * 누르면 대국으로, 끝난 행은 복기로 간다. 처음엔 HISTORY_PREVIEW개만, 나머지는 '모두 보기'로 펼친다.
 * 'games-changed'를 받으면 다시 그린다.
 * @param {HTMLElement} host
 * @param {{ onCount?(n: number): void }} [opts] onCount: 불러올 때마다 기록 개수
 * @returns {() => void} 해제
 */
export function mountGameHistory(host, { onCount } = {}) {
  const ul = document.createElement('ul');
  ul.className = 'history';
  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'history-more';
  more.textContent = '모두 보기';
  more.hidden = true;
  host.append(ul, more);
  let expanded = false;
  let last = [];
  more.addEventListener('click', () => {
    expanded = true;
    render(last);
  });

  // 이동은 go()로: 대전 중이면 저장 여부를 먼저 묻는다
  ul.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    go(a.getAttribute('href'));
  });

  function render(games) {
    last = games;
    ul.replaceChildren();
    const shown = expanded ? games : games.slice(0, HISTORY_PREVIEW);
    more.hidden = shown.length === games.length;
    if (!games.length) {
      const li = document.createElement('li');
      li.className = 'history-empty';
      li.textContent = '아직 둔 게임이 없어요.';
      ul.append(li);
    }
    for (const g of shown) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.className = 'history-row';
      a.href = g.status === 'ongoing' ? `#/game/${g.id}` : `#/review/${g.id}`;
      const out = shortOutcome(g);
      a.innerHTML = `${gamePortrait(g)}<span class="history-match"><span class="history-name"></span><small class="history-meta"></small></span><span class="history-result ${out.tone}"></span>`;
      a.querySelector('.history-name').textContent = matchLabel(g);
      a.querySelector('.history-meta').textContent = historyMeta(g);
      a.querySelector('.history-result').textContent = out.text;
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
    if (!alive) return;
    onCount?.(games.length);
    render(sortHistory(games));
  }
  // 수마다 저장되므로 몰아서 한 번에 갱신한다
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(refresh, 150);
  };
  window.addEventListener('games-changed', schedule);
  // 처음 불러오는 동안은 빈 카드 대신 기록 줄 모양 스켈레톤(초상화·이름·날짜·결과 자리)
  for (let i = 0; i < 3; i++) {
    const li = document.createElement('li');
    li.className = 'history-skeleton';
    li.setAttribute('aria-hidden', 'true');
    li.innerHTML = '<span class="history-row"><span class="sk-pt"></span><span class="history-match"><span class="sk-line"></span><span class="sk-line short"></span></span><span class="sk-res"></span></span>';
    ul.append(li);
  }
  refresh();

  return () => {
    alive = false;
    clearTimeout(timer);
    window.removeEventListener('games-changed', schedule);
    ul.remove();
    more.remove();
  };
}
