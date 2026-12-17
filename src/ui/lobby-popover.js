import { getProfile } from '../profile.js';
import { onPeopleChange, getStatus, getSelfId, publicName } from '../net/lobby.js';
import { onLobbyChat, sendLobbyChat, canLobbyChat } from '../net/lobby-chat.js';
import { CHAT_MAX } from '../net/sync.js';
import { hasUnreadSince, getUnreadMark, markLobbyRead } from '../net/lobby-unread.js';
import { icon } from './icons.js';
import { avatarPortrait } from './portrait.js';
import { groupChat } from './chat-groups.js';

const timeFmt = new Intl.DateTimeFormat('ko', { hour: '2-digit', minute: '2-digit', hour12: false });

/**
 * 아래 네비게이션 바의 로비 탭: 새 채팅 녹색 점, 누르면 바 위로 유리 팝업.
 * 왼쪽은 말풍선 채팅(내 글 오른쪽 검정, 남의 글 왼쪽 흰 유리에 얼굴·이름, 이어 쓰면 묶음), 오른쪽은 접속자(얼굴·초록 점).
 * 녹색 점은 페이지를 연 뒤(또는 로비를 마지막으로 연 뒤) 다른 사람이 보낸 메시지만 센다.
 * 읽음 상태는 저장하지 않는다. 팝업 바깥을 누르거나 Esc를 누르면 닫힌다.
 * @param {HTMLElement} host 로비 아이콘을 넣을 곳
 * @param {{ popHost?: HTMLElement, label?: string, iconSize?: number }} [opts] popHost: 팝업을 넣을 곳.
 *   바(유리) 안에 두면 브라우저가 유리 안의 유리를 흐리게 하지 못해 뒤가 그대로 비치므로 바 바깥에 둔다.
 *   label: 아이콘 아래 작은 글자(탭 이름)
 * @returns {() => void} 해제
 */
export function mountLobby(host, { popHost = null, label = '', iconSize = 20 } = {}) {
  const root = document.createElement('div');
  root.className = 'lobby';
  root.innerHTML = `
    <button type="button" class="dock-btn lobby-btn" title="로비" aria-label="로비 열기" aria-expanded="false" aria-haspopup="dialog">
      ${icon('chat', iconSize)}<span class="lobby-dot" aria-hidden="true"></span>${label ? `<span class="nav-label">${label}</span>` : ''}
    </button>
    <div class="lobby-pop" role="dialog" aria-label="로비" hidden>
      <div class="lobby-chat">
        <div class="lobby-head"><b>로비</b><span data-online></span></div>
        <ol class="lobby-log" data-log aria-live="polite"></ol>
        <form class="lobby-form" data-form>
          <input type="text" class="lobby-input" data-input maxlength="${CHAT_MAX}" autocomplete="off" aria-label="로비 채팅 메시지" />
          <button type="submit" class="lobby-send" aria-label="보내기" data-send>${icon('arrowUp', 16)}</button>
        </form>
      </div>
      <div class="lobby-side"><span class="lobby-side-cap">접속</span><ul class="lobby-people" data-people aria-label="접속자"></ul></div>
    </div>`;
  host.append(root);
  let pop = null;
  const $ = (sel) => root.querySelector(sel) ?? pop?.querySelector(sel);
  const btn = $('.lobby-btn');
  pop = $('.lobby-pop');
  if (popHost) popHost.append(pop);
  const log = $('[data-log]');
  const input = $('[data-input]');

  let people = [];
  let messages = [];
  const isOpen = () => !pop.hidden;

  // ----- 알약과 점 -----
  function renderButton() {
    const status = getStatus();
    root.classList.toggle('offline', status !== 'ready');
    btn.setAttribute('aria-label', status === 'ready' ? `로비 열기, 접속 ${people.length + 1}명` : '로비 열기');
    $('[data-online]').textContent = status === 'ready' ? `${people.length + 1}명 접속` : '';
  }
  function renderDot() {
    if (isOpen()) markLobbyRead();
    root.classList.toggle('unread', !isOpen() && hasUnreadSince(messages, getUnreadMark(), getSelfId()));
  }

  // ----- 팝업: 채팅 -----
  // 보낸 사람 얼굴은 지금 접속자에서 찾는다(메시지에는 얼굴이 없다). 나갔으면 로고
  const faceOf = (from) => people.find((p) => p.userId === from)?.avatar ?? { type: 'logo' };
  function renderChat() {
    const self = getSelfId();
    const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 24;
    log.replaceChildren();
    for (const item of groupChat(messages, self)) {
      const li = document.createElement('li');
      if (item.kind === 'time') {
        li.className = 'lobby-time';
        li.textContent = timeFmt.format(item.at);
        log.append(li);
        continue;
      }
      const { msg, mine, first } = item;
      li.className = `lobby-msg${mine ? ' mine' : ''}${first ? '' : ' cont'}`;
      li.title = timeFmt.format(msg.at);
      if (!mine && first) {
        const who = document.createElement('span');
        who.className = 'lobby-name';
        who.textContent = msg.name;
        li.append(who);
      }
      const row = document.createElement('div');
      row.className = 'lobby-row';
      if (!mine) {
        const face = document.createElement('span');
        face.className = 'lobby-face';
        face.innerHTML = first ? avatarPortrait(faceOf(msg.from)) : '';
        row.append(face);
      }
      const bubble = document.createElement('span');
      bubble.className = 'lobby-bubble';
      bubble.textContent = msg.text;
      row.append(bubble);
      li.append(row);
      log.append(li);
    }
    if (atBottom || messages[messages.length - 1]?.from === self) log.scrollTop = log.scrollHeight;
  }
  function renderInput() {
    input.disabled = !canLobbyChat();
    $('[data-send]').disabled = input.disabled;
    input.placeholder = input.disabled ? (getStatus() === 'elsewhere' ? '다른 탭에서 열려 있어요' : '') : '메시지';
  }

  // ----- 팝업: 접속자 -----
  function renderPeople() {
    const ul = $('[data-people]');
    ul.replaceChildren();
    if (getStatus() !== 'ready') return;
    const person = (name, avatar, isMe) => {
      const li = document.createElement('li');
      if (isMe) li.className = 'me';
      li.innerHTML = `<span class="lobby-av">${avatarPortrait(avatar)}<i></i></span><span class="lobby-pname"></span>`;
      li.querySelector('.lobby-pname').textContent = name;
      return li;
    };
    ul.append(person(publicName(getProfile().nickname, getSelfId()), getProfile().avatar, true));
    for (const p of people) ul.append(person(p.nickname, p.avatar, false));
  }

  // ----- 열고 닫기 -----
  function open() {
    pop.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    window.dispatchEvent(new CustomEvent('home-pop-open', { detail: 'lobby' }));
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
    if (!isOpen() || root.contains(e.target) || pop.contains(e.target)) return;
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
  // 홈의 다른 팝업(배경 고르기)이 열리면 닫는다
  const onOtherOpen = (e) => e.detail !== 'lobby' && isOpen() && close();
  document.addEventListener('pointerdown', onDocDown, true);
  document.addEventListener('keydown', onKey);
  window.addEventListener('home-pop-open', onOtherOpen);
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
    renderButton();
    renderPeople();
    renderInput();
    renderChat(); // 얼굴을 접속자에서 찾으니 사람이 바뀌면 다시 그린다
  });
  const onProfile = () => {
    renderPeople();
  };
  window.addEventListener('profile-changed', onProfile);

  return () => {
    offChat();
    offPeople();
    window.removeEventListener('profile-changed', onProfile);
    document.removeEventListener('pointerdown', onDocDown, true);
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('home-pop-open', onOtherOpen);
    root.remove();
    pop.remove();
  };
}
