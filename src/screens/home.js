import { navigate } from '../router.js';
import { startGame } from '../game-start.js';
import { getProfile, setProfile, cleanNickname, NICKNAME_MAX } from '../profile.js';
import { onPeopleChange, getStatus, getSelfId, publicName } from '../net/lobby.js';
import { challenge, inOnlineGame } from '../net/online-game.js';
import { avatarPortrait } from '../ui/portrait.js';
import logoUrl from '../assets/logo.png';

/** 새 게임: 봇과·코치와·로컬 중 고르고, 지금 접속한 사람에게 대국을 신청한다(이어하기는 사이드바에) */
export function mount(container) {
  const root = document.createElement('main');
  root.className = 'home';
  root.innerHTML = `
    <div class="home-inner">
      <h1 class="logo"><img src="${logoUrl}" alt="" width="70" height="96" />Archess</h1>
      <div class="home-body">
        <nav class="home-menu">
          <a class="btn" href="#/setup/bot">봇과 플레이</a>
          <a class="btn" href="#/setup/coach">코치와 플레이</a>
          <button type="button" class="btn" data-local>로컬 플레이</button>
        </nav>
        <section class="lobby" aria-label="지금 접속한 사람">
          <header class="lobby-head"><span>지금 접속 중</span><span class="lobby-count" data-count></span></header>
          <div class="lobby-me" data-me></div>
          <ul class="lobby-list" data-people></ul>
        </section>
      </div>
    </div>`;
  container.append(root);
  const $ = (sel) => root.querySelector(sel);

  // 로컬 플레이는 고를 것이 없으니 바로 시작한다 (자동 뒤집기는 게임 메뉴에서)
  const local = $('[data-local]');
  local.addEventListener('click', async () => {
    local.disabled = true;
    try {
      const id = await startGame({ mode: 'local' });
      if (id) navigate(`#/game/${id}`);
    } finally {
      local.disabled = false;
    }
  });

  // ----- 내 닉네임(바로 바꿀 수 있다) -----
  let editing = false;
  function renderMe() {
    const p = getProfile();
    const me = $('[data-me]');
    me.replaceChildren();
    me.insertAdjacentHTML('beforeend', avatarPortrait(p.avatar));
    if (editing) {
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'lobby-nick-input';
      input.maxLength = NICKNAME_MAX;
      input.value = p.nickname;
      input.placeholder = '닉네임';
      input.setAttribute('aria-label', '닉네임');
      const save = document.createElement('button');
      save.type = 'button';
      save.className = 'btn btn-small btn-primary';
      save.textContent = '저장';
      const commit = () => {
        const nick = cleanNickname(input.value);
        if (!nick) return input.focus();
        editing = false;
        if (nick !== p.nickname) setProfile({ ...getProfile(), nickname: nick }); // profile-changed로 다시 그린다
        renderMe();
      };
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') commit();
        if (e.key === 'Escape') {
          editing = false;
          renderMe();
        }
      });
      save.addEventListener('click', commit);
      me.append(input, save);
      input.focus();
      input.select();
      return;
    }
    const name = document.createElement('span');
    name.className = 'lobby-name';
    name.textContent = publicName(p.nickname, getSelfId() ?? '????');
    const tag = document.createElement('span');
    tag.className = 'lobby-tag';
    tag.textContent = '나';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'btn btn-small';
    edit.textContent = '닉네임 변경';
    edit.addEventListener('click', () => {
      editing = true;
      renderMe();
    });
    me.append(name, tag, edit);
  }

  // ----- 접속자 목록 -----
  function renderPeople(people) {
    const ul = $('[data-people]');
    ul.replaceChildren();
    const status = getStatus();
    $('[data-count]').textContent = status === 'ready' ? `${people.length + 1}명` : '';
    if (status !== 'ready' || !people.length) {
      const li = document.createElement('li');
      li.className = 'lobby-empty';
      li.textContent =
        status === 'error'
          ? '접속자 목록에 연결하지 못했어요. 새로고침해 보세요.'
          : status === 'ready'
            ? '아직 다른 사람이 없어요. 이 페이지 주소를 친구에게 보내 보세요.'
            : '연결하는 중…';
      ul.append(li);
      return;
    }
    const busyMe = inOnlineGame();
    for (const p of people) {
      const li = document.createElement('li');
      li.className = 'lobby-person';
      li.insertAdjacentHTML('beforeend', avatarPortrait(p.avatar));
      const name = document.createElement('span');
      name.className = 'lobby-name';
      name.textContent = p.nickname;
      li.append(name);
      if (p.busy) {
        const tag = document.createElement('span');
        tag.className = 'lobby-tag';
        tag.textContent = '대국 중';
        li.append(tag);
      } else {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-small';
        b.textContent = '대국 신청';
        b.disabled = busyMe;
        if (busyMe) b.title = '진행 중인 온라인 대국이 있어요';
        b.addEventListener('click', () => challenge(p.userId));
        li.append(b);
      }
      ul.append(li);
    }
  }

  renderMe();
  const offPeople = onPeopleChange((people) => {
    renderPeople(people);
    if (!editing) renderMe(); // 연결되면 'guest xxxx' 이름이 정해진다
  });
  const onProfile = () => {
    if (!editing) renderMe();
  };
  window.addEventListener('profile-changed', onProfile);

  return () => {
    offPeople();
    window.removeEventListener('profile-changed', onProfile);
  };
}
