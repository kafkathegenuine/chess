import { Chess } from 'chess.js';
import { Chessground } from 'chessground';
import { navigate } from '../router.js';
import { startGame } from '../game-start.js';
import { getProfile, setProfile, cleanNickname, NICKNAME_MAX, DEFAULT_PROFILE } from '../profile.js';
import { getPref } from '../prefs.js';
import { getOngoingGame } from '../storage/games-repo.js';
import { onPeopleChange, getStatus, getSelfId, publicName } from '../net/lobby.js';
import { startSeek, stopSeek, seekingSince, onOnlineChange } from '../net/online-game.js';
import { botPortrait, coachPortrait, localPortrait } from '../ui/portrait.js';
import { matchLabel, COLOR_LABEL } from '../ui/labels.js';
import { coachFor } from '../coach/coaches.js';
import { onLobbyChat, sendLobbyChat, canLobbyChat } from '../net/lobby-chat.js';
import { CHAT_MAX } from '../net/sync.js';

const COLOR_NOTE = { ...COLOR_LABEL, random: '랜덤' };
const knights = '<span class="mode-knights" aria-hidden="true"><span class="cg-wrap"><piece class="knight white"></piece></span><span class="cg-wrap"><piece class="knight black"></piece></span></span>';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * 홈: 진행 중인 게임 이어하기, 새 게임 네 가지(온라인·봇·코치·로컬), 아래에 로비(채팅과 접속자).
 * 온라인은 특정 사람에게 신청하지 않고, 누른 사람끼리 짝지어 바로 시작한다(online-game.js).
 */
export function mount(container) {
  const root = document.createElement('main');
  root.className = 'home';
  const elo = getPref('botElo');
  root.innerHTML = `
    <div class="home-inner">
      <section class="resume" data-resume hidden aria-label="진행 중인 게임"></section>
      <nav aria-label="새 게임">
        <ul class="modes">
          <li><button type="button" class="mode" data-online>${knights}<b>온라인</b><span class="mode-note" data-online-note></span></button></li>
          <li><a class="mode" href="#/setup/bot"><span class="mode-pic">${botPortrait(elo)}</span><b>봇</b><span class="mode-note">지난번 <strong>${elo}</strong>, ${COLOR_NOTE[getPref('botColor')] ?? '랜덤'}</span></a></li>
          <li><a class="mode" href="#/setup/coach"><span class="mode-pic">${coachPortrait(elo)}</span><b>코치</b><span class="mode-note">지난번 <strong>${esc(coachFor(elo)?.name ?? '')}</strong></span></a></li>
          <li><button type="button" class="mode" data-local><span class="mode-pic">${localPortrait()}</span><b>로컬</b><span class="mode-note">한 화면에서 둘이</span></button></li>
        </ul>
      </nav>
      <section class="hall" aria-label="로비">
        <div class="hall-chat">
          <ol class="hall-log" data-chat-log aria-live="polite"></ol>
          <form data-chat-form>
            <input type="text" class="hall-input" data-chat-input maxlength="${CHAT_MAX}" autocomplete="off" aria-label="로비 채팅 메시지" />
          </form>
        </div>
        <div class="hall-people">
          <h2 data-count></h2>
          <ul data-people></ul>
        </div>
      </section>
    </div>`;
  container.append(root);
  const $ = (sel) => root.querySelector(sel);

  // ----- 이어하기 -----
  let board = null;
  let alive = true;
  getOngoingGame()
    .then((g) => {
      if (alive && g) renderResume(g);
    })
    .catch(() => {});

  function renderResume(g) {
    const chess = new Chess();
    try {
      chess.loadPgn(g.pgn);
    } catch {
      return;
    }
    const moves = chess.history({ verbose: true });
    const startPly = moves.length && moves[0].before.split(' ')[1] === 'b' ? 1 : 0;
    const recent = moves.slice(-4).map((m, i, arr) => {
      const ply = startPly + moves.length - arr.length + i;
      const no = Math.floor(ply / 2) + 1;
      if (ply % 2 === 0) return `${no}. ${m.san}`;
      return i === 0 ? `${no}... ${m.san}` : m.san;
    });
    const turn = chess.turn() === 'w' ? 'white' : 'black';
    const turnText = g.myColor ? (turn === g.myColor ? '내 차례' : '상대 차례') : `${COLOR_LABEL[turn]} 차례`;
    const el = $('[data-resume]');
    el.hidden = false;
    el.innerHTML = `
      <div class="resume-board cg-wrap" data-mini></div>
      <div>
        <h1></h1>
        <p class="resume-moves"><span data-moves></span><span class="resume-turn">${turnText}</span></p>
        <a class="btn btn-square" href="#/game/${esc(g.id)}">이어서 두기</a>
      </div>`;
    el.querySelector('h1').textContent = g.mode === 'online' ? `${matchLabel(g)}님과 온라인 대국` : matchLabel(g);
    el.querySelector('[data-moves]').textContent = recent.length ? recent.join(' ') : '아직 둔 수가 없어요';
    const last = moves[moves.length - 1];
    board = Chessground(el.querySelector('[data-mini]'), {
      fen: chess.fen(),
      orientation: g.myColor ?? 'white',
      viewOnly: true,
      coordinates: false,
      lastMove: last ? [last.from, last.to] : undefined,
    });
  }

  // ----- 로컬: 고를 것이 없으니 바로 시작한다 -----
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

  // ----- 온라인: 누르면 상대 찾기, 다시 누르면 취소 -----
  const online = $('[data-online]');
  let people = [];
  online.addEventListener('click', () => (seekingSince() ? stopSeek() : startSeek()));
  function renderOnline() {
    const since = seekingSince();
    const ready = getStatus() === 'ready';
    online.classList.toggle('searching', Boolean(since));
    online.disabled = !ready && !since;
    const note = $('[data-online-note]');
    if (since) {
      const sec = Math.max(0, Math.floor((Date.now() - since) / 1000));
      note.innerHTML = `<span class="wait">찾는 중 ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}</span><span class="cancel">취소</span>`;
      online.setAttribute('aria-label', '온라인 상대 찾기 취소');
      return;
    }
    online.removeAttribute('aria-label');
    const waiting = people.filter((p) => p.seeking).length;
    if (getStatus() === 'error') note.textContent = '연결하지 못했어요';
    else if (!ready) note.textContent = '연결하는 중';
    else if (waiting) note.innerHTML = `<strong>${waiting}명</strong>이 기다리는 중`;
    else note.textContent = '누르면 상대 찾기';
  }
  const tick = setInterval(() => seekingSince() && renderOnline(), 1000);
  const offOnline = onOnlineChange(renderOnline);

  // ----- 접속자: 이름만. 내 이름을 누르면 바로 고친다 -----
  let editingName = false;
  function nameButton() {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'hall-me';
    b.textContent = publicName(getProfile().nickname, getSelfId());
    b.title = '눌러서 닉네임 바꾸기';
    b.addEventListener('click', () => {
      editingName = true;
      renderPeople();
    });
    return b;
  }
  function nameInput() {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'hall-me-input';
    input.maxLength = NICKNAME_MAX;
    const nick = getProfile().nickname;
    input.value = nick === DEFAULT_PROFILE.nickname ? '' : nick;
    input.placeholder = publicName('', getSelfId());
    input.setAttribute('aria-label', '닉네임');
    let done = false;
    const finish = (save) => {
      if (done) return;
      done = true;
      editingName = false;
      // 비우면 손님 이름(Guest-xxxx)으로 돌아간다
      const next = cleanNickname(input.value) || DEFAULT_PROFILE.nickname;
      if (save && next !== getProfile().nickname) setProfile({ ...getProfile(), nickname: next }); // profile-changed로 다시 그린다
      else renderPeople();
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') finish(true);
      if (e.key === 'Escape') finish(false);
    });
    input.addEventListener('blur', () => finish(true));
    requestAnimationFrame(() => {
      input.focus();
      input.select();
    });
    return input;
  }
  function renderPeople() {
    const status = getStatus();
    $('[data-count]').innerHTML = status === 'ready' ? `접속 <b>${people.length + 1}</b>명` : '접속';
    const ul = $('[data-people]');
    // 고치는 중이면 내 줄(입력칸)은 그대로 두고 다른 사람만 다시 그린다
    if (editingName && status === 'ready' && ul.querySelector('.hall-me-input')) {
      while (ul.children.length > 1) ul.lastElementChild.remove();
      for (const p of people) {
        const li = document.createElement('li');
        li.textContent = p.nickname;
        ul.append(li);
      }
      return;
    }
    ul.replaceChildren();
    if (status !== 'ready') {
      const li = document.createElement('li');
      li.className = 'hall-empty';
      li.textContent = status === 'error' ? '연결하지 못했어요. 새로고침해 보세요.' : '연결하는 중…';
      ul.append(li);
      return;
    }
    const me = document.createElement('li');
    me.className = 'me';
    me.append(editingName ? nameInput() : nameButton());
    ul.append(me);
    for (const p of people) {
      const li = document.createElement('li');
      li.textContent = p.nickname;
      ul.append(li);
    }
  }

  // ----- 로비 채팅 -----
  const log = $('[data-chat-log]');
  const timeFmt = new Intl.DateTimeFormat('ko', { hour: '2-digit', minute: '2-digit', hour12: false });
  function renderChat(msgs) {
    const self = getSelfId();
    const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 24;
    log.replaceChildren();
    if (!msgs.length) {
      const li = document.createElement('li');
      li.className = 'hall-empty';
      li.textContent = '아직 대화가 없어요.';
      log.append(li);
    }
    for (const m of msgs) {
      const li = document.createElement('li');
      li.className = m.from === self ? 'hall-msg mine' : 'hall-msg';
      const who = document.createElement('b');
      who.textContent = m.name;
      const text = document.createElement('p');
      text.textContent = m.text;
      const at = document.createElement('time');
      at.dateTime = new Date(m.at).toISOString();
      at.textContent = timeFmt.format(m.at);
      at.title = new Date(m.at).toLocaleString();
      li.append(who, text, at);
      log.append(li);
    }
    if (atBottom || msgs[msgs.length - 1]?.from === self) log.scrollTop = log.scrollHeight;
  }
  function renderChatInput() {
    const input = $('[data-chat-input]');
    input.disabled = !canLobbyChat();
    input.placeholder = input.disabled ? '연결하는 중…' : '접속한 사람 모두에게 보내기';
  }
  $('[data-chat-form]').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('[data-chat-input]');
    if (sendLobbyChat(input.value)) input.value = '';
  });
  const offChat = onLobbyChat(renderChat);
  log.scrollTop = log.scrollHeight;

  const offPeople = onPeopleChange((list) => {
    people = list;
    renderPeople();
    renderOnline();
    renderChatInput();
  });
  window.addEventListener('profile-changed', renderPeople);

  return () => {
    alive = false;
    stopSeek(); // 홈을 떠나면 상대 찾기를 그만둔다
    clearInterval(tick);
    offOnline();
    offPeople();
    offChat();
    board?.destroy();
    window.removeEventListener('profile-changed', renderPeople);
  };
}
