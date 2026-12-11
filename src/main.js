import 'chessground/assets/chessground.base.css';
import 'chessground/assets/chessground.brown.css';
import 'chessground/assets/chessground.cburnett.css';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './styles/app.css';

import { startRouter } from './router.js';
import { getOngoingGame } from './storage/games-repo.js';
import { createSidebar } from './ui/sidebar.js';
import { applyBoardTheme } from './ui/board-themes.js';
import { startLobby } from './net/lobby.js';
import { startOnline } from './net/online-game.js';
import { startLobbyChat } from './net/lobby-chat.js';
import { startCloudSync } from './net/cloud-sync.js';
import { isAuthReturn, finishLinkLogin } from './net/cloud.js';
import { showToast } from './ui/toast.js';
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
startOnline();
startLobbyChat();
startCloudSync().catch((err) => console.error('동기화를 시작하지 못했어요', err));
// 다른 탭에서 프로필을 바꾸면 이 탭도 따라간다(사이드바·접속자 목록의 닉네임)
window.addEventListener('storage', (e) => {
  if (e.key === 'chess.profile') window.dispatchEvent(new Event('profile-changed'));
});
startLobby(); // 앱을 연 사람은 모두 접속자 목록에 들어간다

// 주소 없이 앱을 열었을 때 진행 중인 게임이 있으면 그 게임부터 보여 준다
async function start() {
  // 메일 링크로 로그인하고 돌아옴: 로그인을 끝내고 토큰이 든 주소를 지운다(라우터가 화면 주소로 읽지 않게)
  if (isAuthReturn()) {
    const result = await finishLinkLogin().catch(() => 'error');
    history.replaceState(null, '', location.pathname + location.search);
    showToast(result === 'ok' ? '로그인했어요. 기록을 맞추는 중이에요.' : '로그인 링크가 만료됐거나 잘못됐어요. 다시 받아 주세요.');
  }
  if (!location.hash || location.hash === '#') {
    const ongoing = await getOngoingGame().catch(() => null);
    if (ongoing) history.replaceState(null, '', `#/game/${ongoing.id}`);
  }
  startRouter(document.getElementById('app'), routes, notFound);
}
start();
