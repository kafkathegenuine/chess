import 'chessground/assets/chessground.base.css';
import 'chessground/assets/chessground.brown.css';
import 'chessground/assets/chessground.cburnett.css';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './styles/app.css';

import { startRouter } from './router.js';
import { getOngoingGame } from './storage/games-repo.js';
import { createSidebar } from './ui/sidebar.js';
import { applyBoardTheme } from './ui/board-themes.js';
import * as home from './screens/home.js';
import * as setup from './screens/setup.js';
import * as play from './screens/play.js';
import * as review from './screens/review.js';
import * as settings from './screens/settings.js';

const redirect = (hash) => ({
  mount() {
    location.replace(hash);
  },
});

const routes = [
  { pattern: '#/', screen: home },
  { pattern: '#/setup/:mode', screen: setup },
  { pattern: '#/game/:id', screen: play },
  { pattern: '#/review/:id', screen: review },
  { pattern: '#/review/:id/:from', screen: review },
  { pattern: '#/settings', screen: settings },
  { pattern: '#/history', screen: redirect('#/') }, // 대전기록은 사이드바로 옮겼다
];

const notFound = {
  mount(container) {
    const root = document.createElement('main');
    root.className = 'home';
    root.innerHTML = `<div class="home-inner"><h1>없는 페이지예요</h1><a class="btn btn-primary" href="#/">새 게임</a></div>`;
    container.append(root);
  },
};

applyBoardTheme();
createSidebar(document.getElementById('sidebar'));

// 주소 없이 앱을 열었을 때 진행 중인 게임이 있으면 그 게임부터 보여 준다
async function start() {
  if (!location.hash || location.hash === '#') {
    const ongoing = await getOngoingGame().catch(() => null);
    if (ongoing) history.replaceState(null, '', `#/game/${ongoing.id}`);
  }
  startRouter(document.getElementById('app'), routes, notFound);
}
start();
