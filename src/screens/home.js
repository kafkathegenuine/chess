import { getOngoingGame } from '../storage/games-repo.js';
import { navigate } from '../router.js';
import { startGame } from '../game-start.js';
import logoUrl from '../assets/logo.png';

export function mount(container) {
  const root = document.createElement('main');
  root.className = 'home';
  root.innerHTML = `
    <div class="home-inner">
      <h1 class="logo"><img src="${logoUrl}" alt="" width="70" height="96" />Archess</h1>
      <nav class="home-menu">
        <a class="btn btn-primary" data-resume hidden>이어하기</a>
        <a class="btn" href="#/setup/bot">봇과 플레이</a>
        <a class="btn" href="#/setup/coach">코치와 플레이</a>
        <button type="button" class="btn" data-local>로컬 플레이</button>
        <a class="btn" href="#/history">대전기록</a>
      </nav>
    </div>`;
  container.append(root);

  // 로컬 플레이는 고를 것이 없으니 바로 시작한다 (자동 뒤집기는 게임 메뉴에서)
  const local = root.querySelector('[data-local]');
  local.addEventListener('click', async () => {
    local.disabled = true;
    try {
      const id = await startGame({ mode: 'local' });
      if (id) navigate(`#/game/${id}`);
    } finally {
      local.disabled = false;
    }
  });

  let disposed = false;
  getOngoingGame()
    .then((g) => {
      if (disposed || !g) return;
      const a = root.querySelector('[data-resume]');
      a.href = `#/game/${g.id}`;
      a.hidden = false;
    })
    .catch((err) => console.error('진행 중 게임을 불러오지 못했어요', err));

  return () => {
    disposed = true;
  };
}
