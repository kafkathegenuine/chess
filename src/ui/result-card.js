import { icon } from './icons.js';
import { gradeIcon } from './grade-icons.js';
import { GRADE_LABEL } from '../analysis/classify.js';
import { refractGlass } from './glass-refraction.js';

import { STAR_POT } from '../stars.js';

const DOWN_EVENTS = ['pointerdown', 'mousedown', 'touchstart'];
const HEAD_ICON = { win: 'trophy', loss: 'flag', draw: 'handshake' };

/**
 * 대국이 그 자리에서 끝났을 때 보드 위에 띄우는 유리 창. 저절로 닫히지 않는다.
 * 바깥 누르기·Esc·X로 닫고, 닫는 누름은 보드로 가지 않는다(로비 팝업과 같은 방식).
 * 말하는 쪽(봇·코치)과 분석 칩은 나중에 채울 수 있다(창을 다시 그리지 않고 그 부분만 바꾼다).
 *
 * @param {HTMLElement} host 창을 넣을 곳(보드를 감싼 상자: 그 가운데에 뜬다)
 * @param {{
 *   title: string, subtitle: string, outcome?: 'win'|'loss'|'draw'|null,
 *   speaker?: { portrait: string, text: string } | null,
 *   highlights?: 'loading' | Array<{ grade: string, count: number }> | null,
 *   onReview(): void,
 *   reward?: number,  봇전에서 받은 스타(0이면 안 보인다)
 *   secondary?: Array<{ label: string, onSelect(): void }>,
 * }} opts
 * @returns {{ close(): void, setSpeech(text: string): void, setHighlights(h: 'loading'|Array|null): void, setProgress(done: number, total: number): void }}
 */
export function openResultCard(host, { title, subtitle, outcome = null, speaker = null, highlights = null, reward = 0, onReview, secondary = [] }) {
  const el = document.createElement('div');
  el.className = 'result-card glass';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', title);
  el.innerHTML = `
    <button type="button" class="result-x" data-close aria-label="닫기" title="닫기">${icon('close', 18)}</button>
    <div class="result-head">${outcome ? `<span class="result-icon result-${outcome}">${icon(HEAD_ICON[outcome], 26)}</span>` : ''}<strong class="result-title"></strong></div>
    <span class="result-sub"></span>
    ${reward > 0 ? rewardMarkup(reward) : ''}
    <div class="result-speaker" data-speaker hidden></div>
    <div class="result-chips" data-chips hidden></div>
    <button type="button" class="result-go" data-review>${icon('review', 20)}<span>게임 리뷰</span></button>
    <div class="result-more" data-more></div>`;
  el.querySelector('.result-title').textContent = title;
  el.querySelector('.result-sub').textContent = subtitle;
  const more = el.querySelector('[data-more]');
  for (const s of secondary) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'result-alt';
    b.textContent = s.label;
    b.addEventListener('click', () => {
      close();
      s.onSelect();
    });
    more.append(b);
  }
  more.hidden = !secondary.length;
  host.append(el);
  const glass = refractGlass(el);
  const stopReward = reward > 0 ? playReward(el, reward) : () => {};

  // 말하는 쪽: 초상화는 한 번만 넣고 글만 바꾼다(이미지가 깜빡이지 않게)
  const speakerBox = el.querySelector('[data-speaker]');
  let speechEl = null;
  if (speaker) {
    speakerBox.hidden = false;
    speakerBox.innerHTML = `${speaker.portrait}<div class="bubble"><p></p></div>`;
    speechEl = speakerBox.querySelector('p');
    speechEl.textContent = speaker.text;
  }

  const chips = el.querySelector('[data-chips]');
  function setHighlights(h) {
    chips.hidden = h == null || (Array.isArray(h) && !h.length);
    if (chips.hidden) return chips.replaceChildren();
    if (h === 'loading') {
      // 분석 중: 칩 모양 틀(아이콘·숫자·이름 자리) 셋 위로 빛이 지나가고, 아래에 진행률
      chips.innerHTML =
        '<span class="result-chip skeleton" aria-hidden="true"><b><i class="sk-dot"></i><i class="sk-num"></i></b><i class="sk-label"></i></span>'.repeat(3) +
        '<span class="result-progress" data-progress role="status">수를 분석하는 중…</span>';
      return;
    }
    chips.innerHTML = h
      .map(
        (x, i) =>
          `<span class="result-chip in" style="animation-delay:${i * 90}ms"><b>${gradeIcon(x.grade)}${x.count}</b>${GRADE_LABEL[x.grade]}</span>`,
      )
      .join('');
  }
  setHighlights(highlights);

  /** 분석 진행률(칩을 기다리는 동안만 보인다) */
  function setProgress(done, total) {
    const p = chips.querySelector('[data-progress]');
    if (p && total) p.textContent = `수를 분석하는 중 · ${Math.min(done, total)}/${total}`;
  }

  let closed = false;
  let swallowUntil = 0; // 닫은 누름에 딸려 오는 mousedown·touchstart도 막는다

  const onDown = (e) => {
    if (!closed && el.contains(e.target)) return;
    if (closed) {
      if (performance.now() < swallowUntil) {
        e.stopPropagation();
        e.preventDefault();
      }
      return;
    }
    e.stopPropagation();
    e.preventDefault();
    swallowUntil = performance.now() + 400;
    close(false);
  };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
  };

  function close(unhookNow = true) {
    if (!closed) {
      closed = true;
      stopReward();
      glass.destroy();
      el.remove();
      document.removeEventListener('keydown', onKey);
    }
    if (unhookNow || performance.now() >= swallowUntil) unhook();
    else setTimeout(unhook, 450);
  }
  function unhook() {
    for (const t of DOWN_EVENTS) document.removeEventListener(t, onDown, true);
  }

  for (const t of DOWN_EVENTS) document.addEventListener(t, onDown, { capture: true, passive: false });
  document.addEventListener('keydown', onKey);
  el.querySelector('[data-close]').addEventListener('click', () => close());
  el.querySelector('[data-review]').addEventListener('click', () => {
    close();
    onReview();
  });

  return {
    close: () => close(),
    setSpeech(text) {
      if (speechEl && !closed) speechEl.textContent = text;
    },
    setHighlights(h) {
      if (!closed) setHighlights(h);
    },
    setProgress(done, total) {
      if (!closed) setProgress(done, total);
    },
  };
}

// ----- 봇전 승리 스타: 한 판에 걸린 다섯 칸이 받은 만큼 하나씩 차오른다(힌트로 쓴 칸은 빈 별에 빗금) -----
const REWARD_DELAY = 420; // 창이 뜨는 움직임이 끝날 무렵 시작
const REWARD_STEP = 230; // 칸 사이 간격

function rewardMarkup(reward) {
  const slots = Array.from(
    { length: STAR_POT },
    (_, i) => `<span class="rs-slot${i >= reward ? ' used' : ''}">${icon('star', 30)}<span class="rs-fill">${icon('starFill', 30)}</span></span>`,
  ).join('');
  return `<div class="result-reward" role="status"><div class="rs-slots" aria-hidden="true">${slots}</div><p class="rs-cap">스타 <b>+${reward}</b></p><span class="sr-only">스타 ${reward}개를 받았어요</span><div class="rs-fx" aria-hidden="true"></div></div>`;
}

/** 칸 채우기 움직임. 동작 줄이기를 켰으면 다 찬 모습만. @returns {() => void} 멈추기 */
function playReward(card, reward) {
  const box = card.querySelector('.result-reward');
  const slots = [...box.querySelectorAll('.rs-slot')];
  const num = box.querySelector('.rs-cap b');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    slots.slice(0, reward).forEach((s) => s.classList.add('on'));
    return () => {};
  }
  box.classList.add('playing');
  num.textContent = '+0';
  const timers = [];
  for (let i = 0; i < reward; i++) {
    timers.push(
      setTimeout(() => {
        const slot = slots[i];
        slot.classList.add('on');
        slot.querySelector('.rs-fill').animate(
          [
            { opacity: 0, scale: 0.2, rotate: '-30deg' },
            { opacity: 1, scale: 1.3, rotate: '8deg', offset: 0.6 },
            { opacity: 1, scale: 1, rotate: '0deg' },
          ],
          { duration: 420, easing: 'cubic-bezier(0.3, 1.4, 0.5, 1)' },
        );
        num.textContent = `+${i + 1}`;
        const last = i === reward - 1;
        sparkle(box.querySelector('.rs-fx'), slot, box, last ? 14 : 6, last ? 52 : 30);
      }, REWARD_DELAY + i * REWARD_STEP),
    );
  }
  return () => timers.forEach(clearTimeout);
}

/** 칸 가운데서 점·작은 별이 사방으로 튄다 */
function sparkle(layer, slot, box, count, dist) {
  const a = slot.getBoundingClientRect();
  const b = box.getBoundingClientRect();
  const x = a.left + a.width / 2 - b.left;
  const y = a.top + a.height / 2 - b.top;
  for (let i = 0; i < count; i++) {
    const mini = Math.random() < 0.4;
    const el = document.createElement('i');
    el.className = mini ? 'rs-mini' : 'rs-dot';
    if (mini) el.innerHTML = icon('starFill', 12);
    layer.append(el);
    const ang = (i / count) * Math.PI * 2 + Math.random() * 0.5;
    const d = dist * (0.6 + Math.random() * 0.6);
    el.animate(
      [
        { transform: `translate(${x}px, ${y}px) scale(0.4)`, opacity: 1 },
        { transform: `translate(${x + Math.cos(ang) * d}px, ${y + Math.sin(ang) * d}px) scale(1) rotate(${Math.random() * 120}deg)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${x + Math.cos(ang) * d * 1.25}px, ${y + Math.sin(ang) * d * 1.25 + 10}px) scale(0.2)`, opacity: 0 },
      ],
      { duration: 650 + Math.random() * 250, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
    ).finished.then(() => el.remove(), () => el.remove());
  }
}
