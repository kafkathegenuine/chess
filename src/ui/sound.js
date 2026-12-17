/**
 * 착수 소리. 파일 없이 Web Audio로 만든다: 단단한 나무 기물을 판에 놓는 짧고 또렷한 '딱'.
 * - 닿는 순간: 아주 짧은(10ms 남짓) 밝은 잡음 '틱' — 소리의 또렷함은 여기서 나온다
 * - 몸통: 높은 나무 울림(700Hz 언저리)과 그 위 배음, 0.05초 안에 사라진다(울림이 길면 둔하게 들린다)
 * - 바닥: 아주 짧은 낮은 '퉁'으로 무게만 살짝
 * 잡는 수는 상대 기물을 치는 밝은 '딱' 뒤에 조금 더 크게 내려놓는다.
 * 높이는 거의 흔들지 않는다(같은 소리가 일정하게 나는 쪽이 깔끔하다).
 */

/**
 * 소리 설계(숫자만, Web Audio 없이 테스트한다). 시각·주파수는 초·Hz, level·amp는 크기.
 * @param {{ capture?: boolean }} opts
 * @returns {Array<{ at: number, level: number, click: { freq: number, q: number, decay: number },
 *   body: Array<{ freq: number, amp: number, decay: number }>, thump: { freq: number, amp: number, decay: number } }>}
 */
export function soundRecipe({ capture = false } = {}) {
  const hit = (at, level, pitch, clickFreq) => ({
    at,
    level,
    click: { freq: clickFreq, q: 0.9, decay: 0.012 },
    body: [
      { freq: pitch, amp: 0.55, decay: 0.05 },
      { freq: pitch * 2.32, amp: 0.22, decay: 0.03 },
    ],
    thump: { freq: 160, amp: 0.25, decay: 0.035 },
  });
  if (capture) return [hit(0, 0.55, 860, 4200), hit(0.045, 0.95, 680, 3200)];
  return [hit(0, 0.8, 720, 3400)];
}

let ctx = null;
let out = null;
let noiseBuf = null;

function setup() {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') ctx.resume();
  if (!out) {
    // 짧은 소리를 고르게 단단하게(작은 소리는 올리고 튀는 끝은 누른다)
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 8;
    comp.ratio.value = 4;
    comp.attack.value = 0.001;
    comp.release.value = 0.05;
    const master = ctx.createGain();
    master.gain.value = 1.1;
    comp.connect(master).connect(ctx.destination);
    out = comp;
  }
  if (!noiseBuf) {
    const len = Math.floor(ctx.sampleRate * 0.03);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
}

/** 감쇠 엔벨로프: t에서 peak까지 거의 바로(1ms) 올라 decay초 동안 사라진다 */
function envelope(gain, t, peak, decay) {
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + 0.001);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);
}

function tone(t, freq, peak, decay, drop = 1.04) {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq * drop, t);
  osc.frequency.exponentialRampToValueAtTime(freq, t + 0.01);
  const g = ctx.createGain();
  envelope(g, t, peak, decay);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + decay + 0.02);
}

function play(t0, h) {
  const t = t0 + h.at;
  // 닿는 순간의 밝은 틱: 낮은 소리를 걷어 내고 한 대역에 모은다
  const click = ctx.createBufferSource();
  click.buffer = noiseBuf;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 1200;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = h.click.freq;
  band.Q.value = h.click.q;
  const cg = ctx.createGain();
  envelope(cg, t, h.level * 0.9, h.click.decay);
  click.connect(hp).connect(band).connect(cg).connect(out);
  click.start(t);
  click.stop(t + 0.03);

  for (const b of h.body) tone(t, b.freq, h.level * b.amp, b.decay);
  tone(t, h.thump.freq, h.level * h.thump.amp, h.thump.decay, 1.3);
}

export function playMoveSound({ capture = false } = {}) {
  try {
    setup();
    const t = ctx.currentTime + 0.005;
    for (const h of soundRecipe({ capture })) play(t, h);
  } catch {
    // 소리를 낼 수 없는 환경이면 조용히 넘어간다
  }
}
