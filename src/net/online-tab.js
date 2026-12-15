/**
 * 온라인(로비·방·온라인 대국)을 쓰는 탭은 브라우저마다 하나.
 *
 * 같은 브라우저의 탭들은 같은 사람(userId)이라 로비에 올리는 내 상태가 하나뿐이다. 탭이 둘이면 마지막으로 올린 탭이
 * 이겨서 다른 탭이 연 방이 목록에서 사라지고, 온라인 대국도 두 탭이 따로 들고 있다가 기보가 갈라질 수 있다.
 * 그래서 Web Locks로 먼저 연 탭 하나만 온라인을 쓰고, 나머지 탭은 '다른 탭에서 열려 있어요'를 보여 준다.
 * '이 탭에서 쓰기'를 누르면 쓰던 탭은 새로고침해 물러나고 이 탭이 이어받는다.
 */
const LOCK = 'archess-online';
const listeners = new Set();
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(LOCK) : null;

let state = 'pending'; // 'pending' | 'active' | 'elsewhere'
let start = null;

/** 이 탭이 온라인을 쓰는지: 'active'(이 탭) | 'elsewhere'(다른 탭) | 'pending'(알아보는 중) */
export const onlineTabState = () => state;

/** @returns 해제 함수 */
export function onOnlineTabChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function set(next) {
  state = next;
  for (const fn of listeners) fn(state);
}

function becomeActive() {
  set('active');
  start();
  return new Promise(() => {}); // 탭이 닫힐 때까지 잠금을 쥐고 있는다
}

/**
 * 앱을 열 때 한 번. 이 탭이 온라인을 쓰게 되면 startFn(로비·방·온라인 대국 시작)을 부른다.
 * @param {() => void} startFn
 */
export function claimOnlineTab(startFn) {
  start = startFn;
  // 잠금을 못 쓰는 브라우저, 개발 중 ?newid(탭마다 다른 사람)는 탭마다 온라인을 쓴다
  const separate = import.meta.env.DEV && new URLSearchParams(location.search).has('newid');
  if (separate || !navigator.locks?.request || !channel) {
    set('active');
    start();
    return;
  }
  navigator.locks
    .request(LOCK, { ifAvailable: true }, (lock) => (lock ? becomeActive() : set('elsewhere')))
    .catch(() => set('elsewhere'));
  // 다른 탭이 이어받겠다고 하면 새로고침해 물러난다(다시 열리면서 '다른 탭에서 열려 있어요'가 된다)
  channel.addEventListener('message', (e) => {
    if (e.data !== 'take' || state !== 'active') return;
    window.dispatchEvent(new Event('online-tab-leaving')); // 방장이면 손님에게 방을 닫았다고 알린다(rooms.js)
    setTimeout(() => location.reload(), 200); // 알림이 나갈 틈을 조금 준다
  });
}

/** 다른 탭에서 쓰던 온라인을 이 탭으로 가져온다 */
export function takeOverOnline() {
  if (state !== 'elsewhere' || !channel) return;
  set('pending');
  // 잠금을 먼저 기다리게 걸어 두고 알린다: 쓰던 탭이 새로고침하며 놓으면 이 탭이 받는다
  navigator.locks.request(LOCK, () => becomeActive()).catch(() => set('elsewhere'));
  channel.postMessage('take');
}
