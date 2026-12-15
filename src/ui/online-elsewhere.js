import { onlineTabState, onOnlineTabChange, takeOverOnline } from '../net/online-tab.js';
import { navigate } from '../router.js';

/**
 * 이 탭이 온라인을 쓰지 않을 때(다른 탭이 쓰는 중) 온라인 화면 대신 보여 주는 안내.
 * '이 탭에서 쓰기'를 누르면 이어받고, 이 탭이 온라인을 쓰게 되면 지금 화면을 다시 그린다.
 * @returns 해제 함수
 */
export function mountOnlineElsewhere(container) {
  const root = document.createElement('main');
  root.className = 'missing';
  root.innerHTML = `
    <div class="missing-inner">
      <h1 data-title></h1>
      <p class="muted" data-text></p>
      <button type="button" class="btn btn-primary" data-take>이 탭에서 쓰기</button>
    </div>`;
  container.append(root);
  const take = root.querySelector('[data-take]');
  take.addEventListener('click', () => takeOverOnline());
  function render(state) {
    if (state === 'active') return navigate(location.hash); // 이 탭이 이어받았다: 원래 화면으로
    const waiting = state === 'pending';
    root.querySelector('[data-title]').textContent = waiting ? '연결하는 중…' : '다른 탭에서 온라인을 쓰고 있어요';
    root.querySelector('[data-text]').textContent = waiting
      ? ''
      : '온라인 대국·방·로비는 한 탭에서만 열 수 있어요. 이 탭으로 가져오면 다른 탭은 새로고침돼요.';
    take.hidden = waiting;
  }
  render(onlineTabState());
  return onOnlineTabChange(render);
}

/** 이 탭에서 온라인 화면을 그려도 되는지 */
export const onlineHere = () => onlineTabState() === 'active';
