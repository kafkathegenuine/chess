import { navigate } from '../router.js';
import { startGame } from '../game-start.js';
import { getStatus, onPeopleChange } from '../net/lobby.js';
import { homeBackground } from '../ui/home-backgrounds.js';
import { getPref } from '../prefs.js';
import { blurFilter } from '../home3d/carousel.js';
import { attachNav } from '../ui/navbar.js';
import { getOngoingGame } from '../storage/games-repo.js';
import { gamePortrait } from '../ui/portrait.js';
import { COLOR_LABEL, moveCountLabel, matchLabel } from '../ui/labels.js';

/** 기물 순서 = 모드 순서: 폰 로컬, 나이트 봇, 비숍 코치, 룩 온라인 */
const MODES = ['로컬', '봇', '코치', '온라인'];
const ONLINE = 3;
const START = 1; // 처음엔 나이트(봇)

/**
 * 홈: 흰 바탕에 검은 3D 기물 회전판. 가운데 기물을 누르면 그 모드로 들어간다.
 * 아래 네비게이션 바(ui/navbar.js)는 모든 화면 공용이다. 홈에 있는 동안은 바를 홈 장면 안으로 데려온다(아래 리퀴드 글라스).
 * 3D 코드는 여기서만 import()로 불러온다. WebGL이 없거나 기물을 못 불러오면 글자 버튼 네 개로 대신한다.
 *
 * 리퀴드 글라스: 홈 자체가 <liquid-glass> 장면이다(vendor/liquid-glass.js). 네비게이션 바에 glass를 달면
 * 그 자리가 굴절 유리가 되고, 장면의 배경으로는 매 프레임 '홈 배경 + 3D 기물'을 합친 그림을 넘긴다
 * (home3d/liquid-backdrop.js). 그래서 유리 너머로 기물까지 휜다.
 * 장면이 WebGL을 못 쓰면 CSS 배경과 흐림 유리가 그대로 보인다(app.css의 [data-renderer='webgl'] 규칙이 안 걸림).
 */
const REFLECTION = 0.5; // 기물 유광에 배경이 비치는 정도
export function mount(container) {
  const root = document.createElement('liquid-glass');
  root.className = 'home';
  root.setAttribute('role', 'main');
  root.innerHTML = `
    <div class="home-stage" data-stage></div>
    <nav class="home-tags" data-label aria-label="모드"></nav>
    <nav class="home-fallback" data-fallback aria-label="새 게임" hidden></nav>`;
  container.append(root);
  const $ = (sel) => root.querySelector(sel);

  let alive = true;
  let busy = false;
  let current = START;
  let carousel = null;
  let fallback = false;

  // ----- 모드 시작 -----
  async function activate(i) {
    if (busy || !alive) return; // 진행 중인 동작이 있으면 두 번째 누름은 무시
    busy = true;
    try {
      if (i === 0) {
        const id = await startGame({ mode: 'local' });
        if (id && alive) navigate(`#/game/${id}`);
      } else if (i === 1) navigate('#/setup/bot');
      else if (i === 2) navigate('#/setup/coach');
      else if (i === ONLINE) navigate('#/online');
    } finally {
      busy = false;
      renderLabel();
    }
  }

  function nameFor(i) {
    return MODES[i];
  }
  function subFor(i) {
    if (i !== ONLINE) return '';
    const s = getStatus();
    if (s === 'error') return '연결하지 못했어요';
    if (s === 'elsewhere') return '다른 탭에서 열려 있어요';
    if (s !== 'ready') return '연결하는 중';
    return '';
  }
  // 기물마다 그 아래에 이름표. 회전판이 매 프레임 알려 주는 자리로 기물과 같이 움직이고,
  // 옆 기물의 이름은 기물처럼 작고 흐리다. 이름을 누르면 그 기물을 누른 것과 같다
  // (가운데면 그 모드로 들어가고, 옆이면 그 기물로 넘어간다).
  const tagsNav = $('[data-label]');
  const tags = MODES.map((_, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'home-tag';
    b.innerHTML = '<span class="home-tag-name"></span><span class="home-tag-sub"></span>';
    b.addEventListener('click', () => {
      if (!carousel) return;
      if (i !== current) return carousel.select(i);
      carousel.press(); // 들렸다 내려앉는 모양만
      activate(i);
    });
    tagsNav.append(b);
    return { b, name: b.firstChild, sub: b.lastChild, filter: '' };
  });
  function placeTags(spots) {
    spots.forEach((p, i) => {
      const t = tags[i];
      t.b.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translateX(-50%) scale(${p.scale.toFixed(3)})`;
      t.b.style.opacity = p.opacity.toFixed(3);
      const f = blurFilter(p.blur);
      if (f !== t.filter) {
        t.b.style.filter = f;
        t.filter = f;
      }
    });
  }

  function renderLabel() {
    if (fallback) return renderFallback();
    tags.forEach((t, i) => {
      t.name.textContent = nameFor(i);
      t.sub.textContent = subFor(i);
      t.b.setAttribute('aria-current', String(i === current));
    });
  }

  // ----- 대체 화면: 글자 버튼 네 개 -----
  function renderFallback() {
    const nav = $('[data-fallback]');
    if (!nav.children.length) {
      MODES.forEach((_, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'home-mode';
        b.addEventListener('click', () => activate(i));
        nav.append(b);
      });
    }
    [...nav.children].forEach((b, i) => {
      b.textContent = nameFor(i);
    });
  }

  // ----- 회전판 불러오기 -----
  import('../home3d/scene.js')
    .then(({ mountCarousel }) =>
      mountCarousel($('[data-stage]'), {
        index: START,
        onChange: (i) => {
          current = i;
          renderLabel();
        },
        onActivate: activate,
        onFrame: placeTags,
      }),
    )
    .then((c) => {
      if (!alive) return c.destroy(); // 불러오는 사이에 떠났으면 바로 치운다
      carousel = c;
      root.classList.add('ready');
      reflect();
    })
    .catch((err) => {
      if (!alive) return;
      console.error('3D 홈을 그리지 못했어요', err);
      fallback = true;
      $('[data-label]').hidden = true;
      $('[data-fallback]').hidden = false;
      renderFallback();
    });

  // ----- 로비 상태 -----
  const offPeople = onPeopleChange(() => renderLabel());

  // ----- 배경: 저장된 것(프로필 > 설정 > 홈 배경). 장면이 준비되기 전엔 홈 바탕(.home[data-bg])이 보이고,
  // 같은 그림을 리퀴드 글라스 장면과 기물 반사에 쓴다
  let bgImage = null;
  function applyBg(id) {
    const bg = homeBackground(id);
    root.dataset.bg = bg.id;
    import('../home3d/liquid-backdrop.js')
      .then(({ backgroundImage }) => backgroundImage(bg.id))
      .then((img) => {
        if (!alive || root.dataset.bg !== bg.id) return; // 그사이 또 바꿨으면 버린다
        bgImage = img;
        reflect();
      })
      .catch((err) => console.error('홈 배경 그림을 못 불러왔어요', err));
  }
  // 기물 유광에 지금 배경이 비치게(바꿀 때만 반사 그림을 다시 굽는다)
  function reflect() {
    if (carousel && bgImage) carousel.setReflection({ image: bgImage, strength: REFLECTION });
  }
  applyBg(getPref('homeBg'));

  // ----- 리퀴드 글라스 -----
  // 네비게이션 바를 이 장면 안으로(glass가 붙는다)
  attachNav(root);
  Promise.all([import('../vendor/liquid-glass.js'), import('../home3d/liquid-backdrop.js')])
    .then(([, { createBackdrop }]) => {
      if (!alive) return;
      const draw = createBackdrop({ scale: Math.min(window.devicePixelRatio || 1, 1.5) });
      root.animatedScene = false; // 배경은 그림 한 장: 바뀔 때만 다시 그린다(매 프레임 그리지 않게)
      root.liveSource = () => {
        const frame = draw(bgImage);
        if (frame) root.classList.add('live'); // 첫 그림부터 캔버스를 보인다(app.css)
        return frame;
      };
    })
    .catch((err) => console.error('리퀴드 글라스를 못 불러왔어요', err));

  // ----- 진행 중 게임: 위쪽 가운데 작은 유리 알약(누르면 이어하기). 장면 안에 있어 WebGL 유리로 휜다 -----
  const resume = document.createElement('a');
  resume.className = 'home-resume glass';
  resume.setAttribute('glass', '');
  root.append(resume);
  let resumeTimer = null;
  async function refreshResume() {
    let g = null;
    try {
      g = await getOngoingGame();
    } catch {
      /* 기록을 못 읽으면 알약 없이 */
    }
    if (!alive) return;
    if (!g) {
      resume.classList.remove('in');
      return;
    }
    const plies = Math.max(0, (g.evals?.length ?? 1) - 1);
    const side = g.myColor ? COLOR_LABEL[g.myColor] : '로컬';
    resume.href = `#/game/${g.id}`;
    resume.setAttribute('aria-label', `${matchLabel(g)}와 두던 게임 이어하기 (${side}, ${moveCountLabel(plies)})`);
    resume.innerHTML = `${gamePortrait(g)}<span class="hr-meta"></span><span class="hr-go">이어하기</span>`;
    resume.querySelector('.hr-meta').textContent = `${side} · ${moveCountLabel(plies)}`;
    // 홈이 자리 잡은 뒤 위에서 스르륵 내려온다
    clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => alive && resume.classList.add('in'), 450);
  }
  const onGames = () => refreshResume();
  window.addEventListener('games-changed', onGames);
  refreshResume();

  document.body.classList.add('on-home');
  renderLabel();

  return () => {
    alive = false;
    clearTimeout(resumeTimer);
    window.removeEventListener('games-changed', onGames);
    offPeople();
    root.liveSource = null;
    attachNav(null);
    document.body.classList.remove('on-home');
    carousel?.destroy();
  };
}
