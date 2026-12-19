import 'chessground/assets/chessground.base.css';
import 'chessground/assets/chessground.brown.css';
import './styles/pieces.css'; // 기물 그림(staunty)
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './styles/app.css';
import './styles/cursor.css';

import { startRouter } from './router.js';
import { createNavbar } from './ui/navbar.js';
import { applyBoardTheme, BOARD_THEMES } from './ui/board-themes.js';
import { HOME_BACKGROUNDS } from './ui/home-backgrounds.js';
import { grandfatherThemes } from './stars.js';
import { getPref } from './prefs.js';
import { startLobby } from './net/lobby.js';
import { startOnline } from './net/online-game.js';
import { startLobbyChat } from './net/lobby-chat.js';
import { startRooms } from './net/rooms.js';
import { claimOnlineTab } from './net/online-tab.js';
import { startCloudSync } from './net/cloud-sync.js';
import { isAuthReturn, finishLogin } from './net/cloud.js';
import { showToast } from './ui/toast.js';
import { refreshBackdrop } from './ui/app-backdrop.js';
import { tabMove } from './ui/nav-tabs.js';
import * as home from './screens/home.js';
import * as setup from './screens/setup.js';
import * as play from './screens/play.js';
import * as review from './screens/review.js';
import * as profile from './screens/profile.js';
import * as online from './screens/online.js';

const routes = [
  { pattern: '#/', screen: home },
  { pattern: '#/setup/:mode', screen: setup },
  { pattern: '#/game/:id', screen: play },
  { pattern: '#/review/:id', screen: review },
  { pattern: '#/review/:id/:from', screen: review },
  { pattern: '#/online', screen: online },
  { pattern: '#/online/:roomId', screen: online },
  { pattern: '#/profile', screen: profile }, // 대전 기록·설정·계정. 옛 #/settings·#/history는 router.js가 여기로 보낸다
  { pattern: '#/profile/:page', screen: profile }, // 프로필 설정·배경 테마·보드 테마·라이선스
];

const notFound = {
  mount(container) {
    const root = document.createElement('main');
    root.className = 'missing';
    root.innerHTML = `<div class="missing-inner"><h1>없는 페이지예요</h1><a class="btn btn-primary" href="#/">새 게임</a></div>`;
    container.append(root);
  },
};

// 스타가 생기기 전부터 쓰던 유료 테마는 산 것으로 친다(처음 한 번만)
grandfatherThemes([
  ['background', HOME_BACKGROUNDS.find((b) => b.id === getPref('homeBg'))],
  ['board', BOARD_THEMES.find((t) => t.id === getPref('boardTheme'))],
]);
applyBoardTheme();
refreshBackdrop(); // 모든 화면 뒤 배경(고른 홈 배경)
createNavbar(document.getElementById('nav'));
// 로비·방·온라인 대국은 브라우저에서 탭 하나만 쓴다(다른 탭은 '다른 탭에서 열려 있어요')
claimOnlineTab(() => {
  startOnline();
  startRooms();
  startLobbyChat();
  startLobby(); // 앱을 연 사람은 모두 접속자 목록에 들어간다
});
startCloudSync().catch((err) => console.error('동기화를 시작하지 못했어요', err));
// 다른 탭에서 프로필을 바꾸면 이 탭도 따라간다(네비게이션 바·접속자 목록)
window.addEventListener('storage', (e) => {
  if (e.key === 'chess.profile') window.dispatchEvent(new Event('profile-changed'));
});

// 앱은 늘 홈에서 시작한다. 진행 중인 게임은 프로필 페이지 대전 기록 맨 위에서 이어 둔다
async function start() {
  // 구글 로그인에서 돌아옴: 로그인을 끝내고 토큰이 든 주소를 지운다(라우터가 화면 주소로 읽지 않게)
  if (isAuthReturn()) {
    const result = await finishLogin().catch(() => 'error');
    history.replaceState(null, '', location.pathname + location.search);
    showToast(result === 'ok' ? '로그인했어요.' : '로그인하지 못했어요. 다시 해 주세요.');
  }
  // 홈 ↔ 프로필: 새 화면 내용이 가는 쪽에서 30px 살짝 밀려 들어온다(app.css의 html[data-tab-move])
  startRouter(document.getElementById('app'), routes, notFound, {
    beforeMount(from, to) {
      const move = tabMove(from, to);
      if (move) document.documentElement.dataset.tabMove = move;
      else delete document.documentElement.dataset.tabMove;
    },
  });
}
start();
