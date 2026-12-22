import { navigate } from '../router.js';
import { getStatus, onPeopleChange } from '../net/lobby.js';
import {
  createRoom,
  joinRoom,
  leaveRoom,
  listRooms,
  onRoomChange,
  onRoomsChange,
  joiningRoomId,
  setHostColor,
  setHostTime,
  startRoomGame,
  myColorIn,
  getRoom,
} from '../net/rooms.js';
import { avatarPortrait } from '../ui/portrait.js';
import { radioGroup } from '../ui/radio-group.js';
import { mountOnlineElsewhere, onlineHere } from '../ui/online-elsewhere.js';
import { COLOR_TILES } from '../ui/color-tiles.js';
import { mountTimeRow } from '../ui/time-picker.js';
import { timeLabel } from '../core/time-control.js';
import { refractGlassAll } from '../ui/glass-refraction.js';

const COLOR_NAME = { white: '백', black: '흑', random: '무작위' };
const STAGE = { pieces: ['rook'], face: 0.15 }; // 홈 회전판의 온라인 기물

/**
 * 온라인: #/online 은 열린 방 목록과 '방 만들기', #/online/:roomId 는 방 안(색·시간을 정하고 시작).
 */
export function mount(container, { roomId }) {
  if (!onlineHere()) return mountOnlineElsewhere(container); // 다른 탭이 온라인을 쓰는 중
  const root = document.createElement('main');
  root.className = 'setup setup-online';
  root.innerHTML = `<div class="setup-stage" data-stage aria-hidden="true"></div><div class="setup-inner" data-inner></div>`;
  container.append(root);
  const inner = root.querySelector('[data-inner]');
  const off = roomId ? mountRoom(inner, roomId) : mountList(inner);

  let stage = null;
  let left = false;
  import('../home3d/single.js')
    .then(({ mountPiece }) => mountPiece(root.querySelector('[data-stage]'), STAGE))
    .then((s) => (left ? s.destroy() : (stage = s)))
    .catch(() => {});
  return () => {
    left = true;
    off();
    stage?.destroy();
  };
}

// ----- 방 목록 -----

function mountList(inner) {
  inner.innerHTML = `
    <h1>온라인 대국</h1>
    <section class="room-mine-section" data-mine-section hidden>
      <h2 class="setup-label">내 방</h2>
      <div class="room-card room-mine" data-mine></div>
    </section>
    <section class="room-list-section">
      <h2 class="setup-label">열린 방</h2>
      <ul class="room-card room-list" data-rooms></ul>
    </section>
    <button type="button" class="btn btn-primary btn-wide" data-create>방 만들기</button>`;
  // 내 방·방 목록 카드는 리퀴드 글라스(안의 줄은 다시 그려도 카드는 그대로)
  const glass = refractGlassAll(inner.querySelectorAll('.room-card'));
  const create = inner.querySelector('[data-create]');
  const ul = inner.querySelector('[data-rooms]');
  const mineBox = inner.querySelector('[data-mine]');

  /** 열어 둔 내 방(다른 화면에 갔다 왔을 때): 돌아가기·나가기 */
  function renderMine(r) {
    mineBox.replaceChildren();
    create.hidden = Boolean(r);
    inner.querySelector('[data-mine-section]').hidden = !r;
    if (!r) return;
    const box = mineBox;
    const host = r.role === 'host';
    box.insertAdjacentHTML('beforeend', avatarPortrait(r.host.avatar));
    const text = document.createElement('div');
    text.className = 'room-text';
    const title = document.createElement('strong');
    title.textContent = r.title;
    const sub = document.createElement('small');
    sub.textContent = host ? (r.guest ? `${r.guest.nickname}님이 들어와 있어요` : '상대를 기다리는 중') : '참여 중인 방';
    text.append(title, sub);
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'btn btn-small btn-primary';
    back.textContent = '방으로';
    back.addEventListener('click', () => navigate(`#/online/${r.id}`));
    const leave = document.createElement('button');
    leave.type = 'button';
    leave.className = 'btn room-mine-leave';
    leave.textContent = host ? '닫기' : '나가기';
    leave.addEventListener('click', () => leaveRoom());
    box.append(text, leave, back);
  }
  create.addEventListener('click', async () => {
    create.disabled = true;
    try {
      await createRoom();
    } finally {
      create.disabled = getStatus() !== 'ready';
    }
  });

  function render() {
    const status = getStatus();
    const mine = getRoom();
    renderMine(mine);
    create.disabled = status !== 'ready';
    ul.replaceChildren();
    const rooms = listRooms().filter((r) => r.id !== mine?.id); // 내가 들어가 있는 방은 위에
    if (status !== 'ready' || !rooms.length) {
      const li = document.createElement('li');
      li.className = 'room-empty';
      li.textContent =
        status === 'error'
          ? '연결하지 못했어요. 새로고침해 보세요.'
          : status !== 'ready'
            ? '연결하는 중…'
            : mine
              ? '다른 열린 방이 없어요.'
              : '열린 방이 없어요. 방을 만들어 상대를 기다려 보세요.';
      ul.append(li);
      return;
    }
    const joining = joiningRoomId();
    for (const r of rooms) {
      const li = document.createElement('li');
      li.className = 'room-item';
      li.insertAdjacentHTML('beforeend', avatarPortrait(r.host.avatar));
      const text = document.createElement('div');
      text.className = 'room-text';
      const title = document.createElement('strong');
      title.textContent = r.title;
      const host = document.createElement('small');
      host.textContent = `${r.host.nickname} · ${timeLabel(r.time)}`;
      text.append(title, host);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-small room-join';
      b.textContent = r.id === joining ? '들어가는 중…' : r.full ? '꽉 참' : '입장';
      b.disabled = r.full || Boolean(joining);
      b.addEventListener('click', () => joinRoom(r.host.userId, r.id));
      li.append(text, b);
      ul.append(li);
    }
  }
  const offRooms = onRoomsChange(render);
  const offRoom = onRoomChange(render); // 들어가는 중 표시
  return () => {
    offRooms();
    offRoom();
    glass.destroy();
  };
}

// ----- 방 안 -----

function mountRoom(inner, roomId) {
  const r0 = getRoom();
  if (!r0 || r0.id !== roomId) {
    queueMicrotask(() => navigate('#/online'));
    return () => {};
  }
  const host = r0.role === 'host';
  inner.innerHTML = `
    <h1 data-title></h1>
    <section>
      <h2 class="setup-label">플레이어</h2>
      <ul class="room-card room-seats" data-seats></ul>
    </section>
    <section>
      <h2 class="setup-label" id="room-color">${host ? '내 색' : '내 색 (방장이 정해요)'}</h2>
      <div class="color-split" role="radiogroup" aria-labelledby="room-color" data-colors></div>
    </section>
    <section><div class="glass" data-time-row></div></section>
    <button type="button" class="btn btn-primary btn-wide" data-start></button>
    <button type="button" class="btn room-leave" data-leave>${host ? '방 닫기' : '방 나가기'}</button>`;
  const $ = (sel) => inner.querySelector(sel);

  const colors = radioGroup(
    $('[data-colors]'),
    COLOR_TILES,
    myColorIn(r0),
    (v) => setHostColor(v),
  );
  if (!host) colors.disable(true);
  const timeRow = mountTimeRow($('[data-time-row]'), { time: r0.time, onChange: setHostTime, readOnly: !host });
  // 플레이어·시간 카드는 리퀴드 글라스
  const glass = refractGlassAll([$('[data-seats]'), $('[data-time-row]')]);

  const start = $('[data-start]');
  start.addEventListener('click', async () => {
    start.disabled = true;
    await startRoomGame();
  });
  $('[data-leave]').addEventListener('click', () => {
    leaveRoom();
    navigate('#/online');
  });

  function seat(p, label) {
    const li = document.createElement('li');
    li.className = 'room-seat';
    if (p) li.insertAdjacentHTML('beforeend', avatarPortrait(p.avatar));
    else li.insertAdjacentHTML('beforeend', '<span class="portrait room-seat-empty" aria-hidden="true"></span>');
    const name = document.createElement('span');
    name.className = 'room-seat-name';
    name.textContent = p ? p.nickname : '상대를 기다리는 중…';
    const tag = document.createElement('span');
    tag.className = 'room-seat-color';
    tag.textContent = label;
    li.append(name, tag);
    return li;
  }

  function render(r) {
    if (!r || r.id !== roomId) return; // 방이 닫히면 rooms.js가 목록으로 보낸다
    $('[data-title]').textContent = r.title;
    const hc = r.hostColor;
    const hostLabel = hc === 'random' ? '무작위' : COLOR_NAME[hc];
    const guestLabel = hc === 'random' ? '무작위' : COLOR_NAME[hc === 'white' ? 'black' : 'white'];
    const seats = $('[data-seats]');
    seats.replaceChildren(seat(r.host, `방장 · ${hostLabel}`), seat(r.guest, r.guest ? guestLabel : ''));
    colors.set(myColorIn(r));
    timeRow.set(r.time);
    if (host) {
      start.hidden = false;
      start.disabled = !r.guest;
      start.textContent = r.guest ? '시작' : '상대를 기다리는 중';
    } else {
      start.disabled = true;
      start.textContent = '방장이 시작하기를 기다리는 중';
    }
  }
  const offRoom = onRoomChange(render);
  const offPeople = onPeopleChange(() => render(getRoom()));

  // 화면을 떠나도 방은 열어 둔다(방 목록 위에 '방으로', 알림에 '방으로')
  return () => {
    offRoom();
    offPeople();
    glass.destroy();
  };
}
