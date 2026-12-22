const ROLE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };

/**
 * 보드 위·아래의 선수 줄: 차례 점, 이름, 보조 표시(레이팅), 잡은 기물, 앞선 점수.
 * 오른쪽 끝에 버튼을 둘 자리(.strip-end)가 있다.
 * @param {HTMLElement} el
 */
export function createPlayerStrip(el) {
  el.classList.add('player-strip');
  el.innerHTML = `<span class="turn-dot" aria-hidden="true"></span><span class="player-portrait"></span><span class="player-name"></span><span class="player-sub"></span><span class="player-material"></span><div class="strip-end"><span class="clock" role="timer" hidden></span></div>`;
  const nameEl = el.querySelector('.player-name');
  const subEl = el.querySelector('.player-sub');
  const portraitEl = el.querySelector('.player-portrait');
  const clockEl = el.querySelector('.clock');
  const material = el.querySelector('.player-material');

  return {
    /** 남은 시간. null이면 시계가 없는 대국 */
    setClock(c) {
      clockEl.hidden = !c;
      if (!c) return;
      if (clockEl.textContent !== c.text) clockEl.textContent = c.text;
      clockEl.classList.toggle('running', c.running);
      clockEl.classList.toggle('low', c.low);
    },
    /** 버튼 등을 넣을 오른쪽 끝 자리 */
    end: el.querySelector('.strip-end'),
    /**
     * @param {{ name: string, sub?: string, portrait?: string, color: 'white'|'black', captured: string[], lead: number,
     *   toMove?: boolean, thinking?: boolean, subTone?: string }} p
     *   portrait: 초상화 HTML(ui/portrait.js), 없으면 비운다
     *   captured: 이 선수가 잡은 상대 기물 종류, lead: 이 선수가 앞선 점수(앞서지 않으면 0 이하)
     */
    render({ name, sub = '', subTone = '', portrait = '', color, captured, lead, toMove = false, thinking = false }) {
      if (portraitEl.innerHTML !== portrait) portraitEl.innerHTML = portrait;
      portraitEl.hidden = !portrait;
      el.classList.toggle('to-move', toMove);
      el.classList.toggle('thinking', thinking);
      nameEl.textContent = name;
      subEl.textContent = sub;
      subEl.className = `player-sub${subTone ? ` ${subTone}` : ''}`;
      subEl.hidden = !sub;

      material.replaceChildren();
      const caps = document.createElement('span');
      caps.className = 'captured cg-wrap';
      const opp = color === 'white' ? 'black' : 'white';
      let prev = null;
      for (const p of captured) {
        const piece = document.createElement('piece');
        piece.className = `${ROLE[p]} ${opp}`;
        if (prev !== null && prev !== p) piece.classList.add('group-start');
        prev = p;
        caps.append(piece);
      }
      material.append(caps);
      if (lead > 0) {
        const score = document.createElement('span');
        score.className = 'material-lead';
        score.textContent = `+${lead}`;
        material.append(score);
      }
    },
  };
}
