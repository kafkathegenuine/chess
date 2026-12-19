import { icon } from './icons.js';
import { gradeIcon } from './grade-icons.js';
import { GRADE_LABEL } from '../analysis/classify.js';
import { refractGlass } from './glass-refraction.js';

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
    ${reward > 0 ? `<span class="result-reward" role="status">${icon('starFill', 18)}<b>+${reward}</b><span class="sr-only">스타를 받았어요</span></span>` : ''}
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
