import moveUrl from '../assets/sounds/move.mp3?url';

/**
 * 착수 소리: 실제 녹음(나무 판 위에 기물을 놓는 소리 한 번)을 Web Audio로 튼다.
 * 출처: "Chess pieces" by Imrius (Freesound #792571), CC BY 4.0 — 한 번 놓는 소리만 잘라 크기를 맞췄다
 * (assets/sounds/CREDITS.md, 프로필 맨 아래 출처 줄).
 * 녹음은 처음 소리를 낼 때 한 번 받아 풀어 두고 다시 쓴다(늦게 들리지 않게).
 */

/**
 * 재생 계획(숫자만, Web Audio 없이 테스트한다). at: 시작(초), gain: 크기.
 * 잡는 수는 기물끼리 부딪히는 작은 소리 뒤에 조금 크게 내려놓는다.
 * @param {{ capture?: boolean }} opts
 * @returns {Array<{ at: number, gain: number }>}
 */
export function moveSoundPlan({ capture = false } = {}) {
  if (capture) return [{ at: 0, gain: 0.45 }, { at: 0.05, gain: 1.2 }];
  return [{ at: 0, gain: 1 }];
}

let ctx = null;
let out = null;
let buffer = null;
let loading = null;

function setup() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  if (!out) {
    out = ctx.createGain();
    out.gain.value = 0.9;
    out.connect(ctx.destination);
  }
  loading ??= fetch(moveUrl)
    .then((r) => r.arrayBuffer())
    .then((data) => new Promise((res, rej) => ctx.decodeAudioData(data, res, rej)))
    .then((b) => (buffer = b))
    .catch(() => {
      loading = null; // 다음에 다시 받아 본다
    });
  return loading;
}

function start(t, gain) {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(g).connect(out);
  src.start(t);
}

export function playMoveSound({ capture = false } = {}) {
  try {
    const ready = setup();
    const go = () => {
      if (!buffer) return;
      const t = ctx.currentTime + 0.005;
      for (const p of moveSoundPlan({ capture })) start(t + p.at, p.gain);
    };
    if (buffer) go();
    else ready?.then(go); // 처음 한 번만: 녹음을 다 받으면 바로 낸다
  } catch {
    // 소리를 낼 수 없는 환경이면 조용히 넘어간다
  }
}
