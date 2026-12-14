import { getProfile } from '../profile.js';
import { onPeopleChange, getStatus, getSelfId, publicName } from '../net/lobby.js';
import { onLobbyChat, sendLobbyChat, canLobbyChat } from '../net/lobby-chat.js';
import { CHAT_MAX } from '../net/sync.js';
import { hasUnreadSince, getUnreadMark, markLobbyRead } from '../net/lobby-unread.js';
import { avatarPortrait } from './portrait.js';

const MAX_FACES = 3;
const timeFmt = new Intl.DateTimeFormat('ko', { hour: '2-digit', minute: '2-digit', hour12: false });

/**
 * 홈 왼쪽 아래 로비: 접속자 얼굴 묶음(최대 3), 새 채팅 녹색 점, 누르면 유리 팝업(왼쪽 채팅, 오른쪽 접속자).
 * 녹색 점은 페이지를 연 뒤(또는 로비를 마지막으로 연 뒤) 다른 사람이 보낸 메시지만 센다.
 * 읽음 상태는 저장하지 않는다. 팝업 바깥을 누르거나 Esc를 누르면 닫힌다.
 * @param {HTMLElement} host
 * @returns {() => void} 해제
 */
export function mountLobby(host) {
  const root = document.createElement('div');
  root.className = 'lobby';
  root.innerHTML = `
    <button type="button" class="lobby-btn" aria-label="로비 열기" aria-expanded="false" aria-haspopup="dialog">
      <span class="lobby-faces" data-faces></span><span class="lobby-dot" aria-hidden="true"></span>
    </button>
    <div class="lobby-pop" role="dialog" aria-label="로비" hidden>
      <div class="lobby-chat">
        <ol class="lobby-log" data-log aria-live="polite"></ol>
        <form data-form>
          <input type="text" class="lobby-input" data-input maxlength="${CHAT_MAX}" autocomplete="off" aria-label="로비 채팅 메시지" />
        </form>
      </div>
      <ul class="lobby-people" data-people aria-label="접속자"></ul>
    </div>`;
  host.append(root);
  const $ = (sel) => root.querySelector(sel);
  const btn = $('.lobby-btn');
  const pop = $('.lobby-pop');
  const log = $('[data-log]');
  const input = $('[data-input]');

  let people = [];
  let messages = [];
  const isOpen = () => !pop.hidden;

  // ----- 얼굴 묶음과 점 -----
  function renderFaces() {
    const status = getStatus();
    const others = people.slice(0, MAX_FACES);
    const faces = others.length ? others.map((p) => p.avatar) : [getProfile().avatar];
    $('[data-faces]').innerHTML = faces.map((a) => avatarPortrait(a)).join('');
    root.classList.toggle('alone', !others.length);
    root.classList.toggle('offline', status !== 'ready');
    btn.setAttribute('aria-label', status === 'ready' ? `로비 열기, 접속 ${people.length + 1}명` : '로비 열기');
  }
  function renderDot() {
    if (isOpen()) markLobbyRead();
    root.classList.toggle('unread', !isOpen() && hasUnreadSince(messages, getUnreadMark(), getSelfId()));
  }

  // ----- 팝업: 채팅 -----
  function renderChat() {
    const self = getSelfId();
    const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 24;
    log.replaceChildren();
    for (const msg of messages) {
      const li = document.createElement('li');
      li.className = msg.from === self ? 'lobby-msg mine' : 'lobby-msg';
      const who = document.createElement('b');
      who.textContent = msg.name;
      const text = document.createElement('span');
      text.textContent = msg.text;
      li.title = timeFmt.format(msg.at);
      li.append(who, text);
      log.append(li);
    }
    if (atBottom || messages[messages.length - 1]?.from === self) log.scrollTop = log.scrollHeight;
  }
  function renderInput() {
    input.disabled = !canLobbyChat();
    input.placeholder = input.disabled ? '' : '메시지';
  }

  // ----- 팝업: 접속자 -----
  function renderPeople() {
    const ul = $('[data-people]');
    ul.replaceChildren();
    if (getStatus() !== 'ready') return;
    const me = document.createElement('li');
    me.className = 'me';
    me.textContent = publicName(getProfile().nickname, getSelfId());
    ul.append(me);
    for (const p of people) {
      const li = document.createElement('li');
      li.textContent = p.nickname;
      ul.append(li);
    }
  }

  // ----- 열고 닫기 -----
  function open() {
    pop.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    renderDot();
    log.scrollTop = log.scrollHeight;
    if (!input.disabled) input.focus();
  }
  function close() {
    pop.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    markLobbyRead();
    renderDot();
  }
  btn.addEventListener('click', () => (isOpen() ? close() : open()));
  // 바깥을 눌러 닫을 때 그 누름은 여기서 끝낸다(뒤의 회전판이 기물 누름으로 받지 않게)
  const onDocDown = (e) => {
    if (!isOpen() || root.contains(e.target)) return;
    e.stopPropagation();
    e.preventDefault();
    close();
  };
  const onKey = (e) => {
    if (e.key === 'Escape' && isOpen()) {
      close();
      btn.focus();
    }
  };
  document.addEventListener('pointerdown', onDocDown, true);
  document.addEventListener('keydown', onKey);
  // 팝업 안의 키(←→ 등)가 회전판으로 새지 않게
  pop.addEventListener('keydown', (e) => e.key !== 'Escape' && e.stopPropagation());

  $('[data-form]').addEventListener('submit', (e) => {
    e.preventDefault();
    if (sendLobbyChat(input.value)) input.value = '';
  });

  const offChat = onLobbyChat((list) => {
    messages = list;
    renderChat();
    renderDot();
  });
  const offPeople = onPeopleChange((list) => {
    people = list;
    renderFaces();
    renderPeople();
    renderInput();
  });
  const onProfile = () => {
    renderFaces();
    renderPeople();
  };
  window.addEventListener('profile-changed', onProfile);

  return () => {
    offChat();
    offPeople();
    window.removeEventListener('profile-changed', onProfile);
    document.removeEventListener('pointerdown', onDocDown, true);
    document.removeEventListener('keydown', onKey);
    root.remove();
  };
}
