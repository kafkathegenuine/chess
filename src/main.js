import 'chessground/assets/chessground.base.css';
import 'chessground/assets/chessground.brown.css';
import 'chessground/assets/chessground.cburnett.css';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './styles/app.css';

import { startRouter } from './router.js';
import * as home from './screens/home.js';
import * as setup from './screens/setup.js';
import * as play from './screens/play.js';
import * as history from './screens/history.js';
import * as review from './screens/review.js';

const routes = [
  { pattern: '#/', screen: home },
  { pattern: '#/setup/:mode', screen: setup },
  { pattern: '#/game/:id', screen: play },
  { pattern: '#/history', screen: history },
  { pattern: '#/review/:id', screen: review },
  { pattern: '#/review/:id/:from', screen: review },
];

const notFound = {
  mount(container) {
    const root = document.createElement('main');
    root.className = 'home';
    root.innerHTML = `<div class="home-inner"><h1>없는 페이지예요</h1><a class="btn btn-primary" href="#/">홈으로</a></div>`;
    container.append(root);
  },
};

startRouter(document.getElementById('app'), routes, notFound);
