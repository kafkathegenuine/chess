/**
 * 착수 소리. 파일 없이 Web Audio로 나무 기물을 판에 놓는 '탁' 소리를 만든다.
 * - 닿는 순간의 짧은 마찰음(잡음을 대역 통과 필터로 깎은 것)
 * - 나무가 울리는 낮은 몸통 소리 두 개(금방 사라지는 사인파)
 * 잡는 수는 상대 기물을 치는 작은 '탁' 뒤에 조금 더 크고 낮게 놓는다.
 * 매번 높이를 조금씩 흔들어 같은 소리가 반복되는 느낌을 줄인다.
 */
let ctx = null;
let out = null;
let noiseBuf = null;

function setup() {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') ctx.resume();
  if (!out) {
    // 너무 날카로운 고음을 살짝 깎는다
    out = ctx.createBiquadFilter();
    out.type = 'lowpass';
    out.frequency.value = 7000;
    out.connect(ctx.destination);
  }
  if (!noiseBuf) {
    const len = Math.floor(ctx.sampleRate * 0.08);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
}

/** 감쇠 엔벨로프: t에서 peak까지 바로 올라 decay초 동안 사라진다 */
function envelope(gain, t, peak, decay) {
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(peak, t + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);
}

/** 기물 한 번 닿는 소리. pitch: 몸통 울림 높이(Hz), level: 크기 */
function knock(t, pitch, level) {
  // 닿는 순간: 2~3kHz 언저리의 짧은 '틱'
  const click = ctx.createBufferSource();
  click.buffer = noiseBuf;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = pitch * 11;
  band.Q.value = 1.4;
  const cg = ctx.createGain();
  envelope(cg, t, level, 0.03);
  click.connect(band).connect(cg).connect(out);
  click.start(t);
  click.stop(t + 0.05);

  // 몸통: 낮은 울림과 그 위 배음. 처음에 살짝 높았다가 내려앉는다
  for (const [mult, amp, decay] of [
    [1, 0.75, 0.075],
    [2.6, 0.35, 0.045],
  ]) {
    const f = pitch * mult;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f * 1.06, t);
    osc.frequency.exponentialRampToValueAtTime(f, t + 0.015);
    const g = ctx.createGain();
    envelope(g, t, level * amp, decay);
    osc.connect(g).connect(out);
    osc.start(t);
    osc.stop(t + decay + 0.02);
  }
}

export function playMoveSound({ capture = false } = {}) {
  try {
    setup();
    const t = ctx.currentTime + 0.005;
    const wobble = 1 + (Math.random() - 0.5) * 0.08;
    if (capture) {
      knock(t, 300 * wobble, 0.25); // 상대 기물을 치는 소리
      knock(t + 0.05, 205 * wobble, 0.6); // 내려놓는 소리
    } else {
      knock(t, 230 * wobble, 0.5);
    }
  } catch {
    // 소리를 낼 수 없는 환경이면 조용히 넘어간다
  }
}
