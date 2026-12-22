import { TIME_GROUPS, TIME_PRESETS, MAX_MINUTES, MAX_INCREMENT, parseTime, cleanTime, timeLabel } from '../core/time-control.js';
import { openModal, button } from './dialog.js';
import { radioGroup } from './radio-group.js';
import { icon } from './icons.js';

const NONE = 'none'; // 라디오 값으로 쓰는 '제한 없음'(밖에서는 null)
const DISMISSED = 'dismissed'; // 고르지 않고 닫음(null은 '제한 없음'이라 따로 둔다)

/**
 * 시간 목록: 직접 설정 · 제한 없음 · 불릿/블리츠/래피드. 시간 창과 로컬 준비 화면이 같이 쓴다.
 * @param {HTMLElement} el
 * @param {{ time: string|null, onChange: (time: string|null) => void, onCustom: () => void }} opts
 */
export function mountTimeList(el, { time, onChange, onCustom }) {
  el.classList.add('time-list');
  const custom = document.createElement('button');
  custom.type = 'button';
  custom.className = 'time-custom';
  custom.addEventListener('click', onCustom);
  const list = document.createElement('div');
  list.setAttribute('role', 'radiogroup');
  list.setAttribute('aria-label', '시간');
  el.append(custom, list);

  const options = [null, ...TIME_PRESETS].map((t) => ({
    value: t ?? NONE,
    label: timeLabel(t),
    html: `<span>${timeLabel(t)}</span>${icon('check', 18)}`,
  }));
  const group = radioGroup(list, options, time ?? NONE, (v) => {
    const t = v === NONE ? null : v;
    renderCustom(t);
    onChange(t);
  });
  // 묶음 제목을 그 묶음 첫 줄 앞에 끼운다
  const rows = [...list.children];
  for (const g of TIME_GROUPS) {
    const h = document.createElement('h3');
    h.textContent = g.title;
    list.insertBefore(h, rows[1 + TIME_PRESETS.indexOf(g.times[0])]);
  }

  /** 직접 정한 시간을 쓰는 중이면 그 값을 줄 끝에 */
  function renderCustom(t) {
    const on = Boolean(t) && !TIME_PRESETS.includes(t);
    custom.classList.toggle('on', on);
    custom.innerHTML = `<span>직접 설정</span><span class="time-custom-value">${on ? timeLabel(t) : ''}${icon('next', 18)}</span>`;
    if (on) rows[0].tabIndex = 0; // 고른 줄이 없어도 키보드로 목록에 들어갈 수 있게
  }
  renderCustom(time);
  return {
    set(t) {
      group.set(t ?? NONE);
      renderCustom(t);
    },
  };
}

/**
 * 시간 창. 좁은 화면에선 아래에서 올라온다.
 * @param {string|null} time 지금 시간
 * @param {{ custom?: boolean }} opts custom: 바로 '직접 설정'으로
 * @returns {Promise<string|null|undefined>} 고른 시간(null은 제한 없음), 그냥 닫으면 undefined
 */
export async function openTimeSheet(time, { custom = false } = {}) {
  const picked = await openModal(
    (box, close) => {
      box.classList.add('time-sheet');
      const showList = () => {
        const body = frame(box, '시간', null, close);
        const el = document.createElement('div');
        body.append(el);
        let picked = time;
        mountTimeList(el, { time, onChange: (t) => (picked = t), onCustom: showCustom });
        // 방향키로는 옮겨 다니기만 하고, 누르거나 Enter면 정하고 닫는다
        el.addEventListener('click', (e) => e.target.closest('.option') && close(picked));
        el.classList.add('time-scroll');
        const on = el.querySelector('[aria-checked="true"]');
        if (on) on.dataset.autofocus = '';
        queueMicrotask(() => on?.scrollIntoView({ block: 'center' }));
      };
      const showCustom = () => {
        const body = frame(box, '직접 설정', custom ? null : showList, close);
        const t = parseTime(time) ?? { minutes: 10, increment: 0 };
        body.append(
          stepper('각자 시간', '분', t.minutes, 1, MAX_MINUTES, (v) => (t.minutes = v)),
          stepper('수마다 추가', '초', t.increment, 0, MAX_INCREMENT, (v) => (t.increment = v)),
        );
        const ok = button('이 시간으로', 'btn btn-primary btn-wide', () => close(cleanTime(`${t.minutes}+${t.increment}`)));
        body.append(ok);
      };
      if (custom) showCustom();
      else showList();
    },
    { dismissValue: DISMISSED },
  );
  return picked === DISMISSED ? undefined : picked;
}

/** 창의 머리(뒤로·제목·닫기)를 새로 그리고 내용 자리를 돌려준다 */
function frame(box, title, onBack, close) {
  const head = document.createElement('header');
  head.innerHTML = `<button type="button" data-back aria-label="뒤로">${icon('back', 20)}</button><h2></h2><button type="button" data-close aria-label="닫기">${icon('close', 18)}</button>`;
  head.querySelector('h2').textContent = title;
  const back = head.querySelector('[data-back]');
  if (onBack) back.addEventListener('click', onBack);
  else back.style.visibility = 'hidden';
  head.querySelector('[data-close]').addEventListener('click', () => close(DISMISSED));
  const body = document.createElement('div');
  // 유리 굴절이 끼워 둔 요소는 남기고 우리 것만 바꾼다
  box.querySelectorAll(':scope > header, :scope > .time-body').forEach((el) => el.remove());
  body.className = 'time-body';
  box.append(head, body);
  return body;
}

/** 값 하나를 −/+ 로. 누르고 있으면 계속 바뀐다 */
function stepper(label, unit, value, min, max, onChange) {
  const row = document.createElement('div');
  row.className = 'time-step';
  row.innerHTML = `<span>${label}</span><div><button type="button" aria-label="${label} 줄이기">−</button><output aria-live="polite"><b></b><small>${unit}</small></output><button type="button" aria-label="${label} 늘리기">+</button></div>`;
  const num = row.querySelector('b');
  const [minus, plus] = row.querySelectorAll('button');
  const set = (v) => {
    value = Math.min(max, Math.max(min, v));
    num.textContent = value;
    minus.disabled = value === min;
    plus.disabled = value === max;
    onChange(value);
  };
  for (const [b, d] of [[minus, -1], [plus, 1]]) {
    let timer = null;
    let held = false;
    const stop = () => {
      clearTimeout(timer);
      timer = null;
    };
    const repeat = () => {
      if (!b.isConnected || b.disabled) return stop();
      held = true;
      set(value + d);
      timer = setTimeout(repeat, 70);
    };
    b.addEventListener('pointerdown', () => {
      held = false;
      stop();
      timer = setTimeout(repeat, 400);
    });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, stop);
    b.addEventListener('click', () => {
      if (!held) set(value + d); // 길게 눌러 이미 바뀌었으면 한 번 더 바꾸지 않는다
      held = false;
    });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  set(value);
  return row;
}

/**
 * 시간 줄: 누르면 시간 창이 열린다.
 * @param {HTMLElement} el 유리 카드
 * @param {{ time: string|null, onChange?: (time: string|null) => void, readOnly?: boolean }} opts
 */
export function mountTimeRow(el, { time, onChange, readOnly = false }) {
  el.classList.add('time-card');
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'time-row';
  b.disabled = readOnly;
  b.innerHTML = `<span>시간</span><span class="time-value"></span>${readOnly ? '' : icon('next', 18)}`;
  el.append(b);
  const set = (t) => {
    time = t;
    b.querySelector('.time-value').textContent = timeLabel(t);
  };
  b.addEventListener('click', async () => {
    const picked = await openTimeSheet(time);
    if (picked === undefined || !b.isConnected) return;
    set(picked);
    onChange?.(picked);
    b.focus();
  });
  set(time);
  return { set };
}
