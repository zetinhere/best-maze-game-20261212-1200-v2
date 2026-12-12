// Synthesized sound only: no audio files, nothing loaded. Two soft voices,
// a high bell for Sol and a low bell for Luna, so your ears can tell which
// moth just bumped, found a shard, or came home.
let ctx = null;
let muted = false;
let stepCount = 0;
const SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, { type = 'sine', dur = 0.18, gain = 0.08, delay = 0, glide = null } = {}) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (glide) osc.frequency.exponentialRampToValueAtTime(glide, t0 + dur);
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}
export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }
export function soundStep() {
  stepCount++;
  tone(SCALE[stepCount % SCALE.length], { type: 'triangle', dur: 0.09, gain: 0.028 });
  tone(SCALE[(stepCount + 2) % SCALE.length] / 2, { type: 'sine', dur: 0.11, gain: 0.022, delay: 0.012 });
}
export function soundBump() { tone(140, { type: 'square', dur: 0.07, gain: 0.018, glide: 90 }); }
export function soundShard(high) {
  const base = high ? 1046.5 : 659.25;
  tone(base, { dur: 0.35, gain: 0.07 });
  tone(base * 1.5, { dur: 0.4, gain: 0.05, delay: 0.07 });
}
export function soundPortal() { tone(420, { type: 'sine', dur: 0.32, gain: 0.05, glide: 1240 }); }
export function soundCurrent() { tone(300, { type: 'triangle', dur: 0.2, gain: 0.035, glide: 520 }); }
export function soundCharm() {
  tone(880, { dur: 0.25, gain: 0.05 });
  tone(587.33, { dur: 0.3, gain: 0.05, delay: 0.09 });
}
export function soundRoost(high) {
  const base = high ? 783.99 : 523.25;
  tone(base, { dur: 0.5, gain: 0.06 });
  tone(base * 1.25, { dur: 0.5, gain: 0.05, delay: 0.1 });
}
export function soundWin() {
  [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
    tone(f, { type: 'triangle', dur: 0.55, gain: 0.06, delay: i * 0.11 }));
}
export function soundClick() { tone(700, { type: 'triangle', dur: 0.06, gain: 0.03 }); }
