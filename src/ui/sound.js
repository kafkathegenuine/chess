/**
 * 착수 소리. 파일 없이 Web Audio로 짧은 '톡' 소리를 만든다.
 * 잡는 수는 조금 더 낮고 크게.
 */
let ctx = null;

export function playMoveSound({ capture = false } = {}) {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(capture ? 260 : 340, t);
    osc.frequency.exponentialRampToValueAtTime(capture ? 90 : 120, t + 0.08);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(capture ? 0.5 : 0.35, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + (capture ? 0.14 : 0.09));
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.16);
  } catch {
    // 소리를 낼 수 없는 환경이면 조용히 넘어간다
  }
}
