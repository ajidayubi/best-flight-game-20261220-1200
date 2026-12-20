// Synthesised sound for Northlight Ferry — no audio files, everything is
// oscillators and filtered noise: the puttering engine, wind over the
// wings, the ring chime, the stall horn and the thump of the skis.

let ctx = null, engine = null, engineGain = null, windGain = null, muted = false;

export function startAudio() {
  if (ctx) { ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();

  // Engine: two detuned saws through a lowpass, pitch follows the throttle.
  engineGain = ctx.createGain(); engineGain.gain.value = 0.0;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass"; filter.frequency.value = 620;
  engine = [ctx.createOscillator(), ctx.createOscillator()];
  engine[0].type = "sawtooth"; engine[1].type = "square";
  engine[0].frequency.value = 74; engine[1].frequency.value = 37;
  const sub = ctx.createGain(); sub.gain.value = 0.55;
  engine[0].connect(filter); engine[1].connect(sub); sub.connect(filter);
  filter.connect(engineGain); engineGain.connect(ctx.destination);
  engine.forEach((o) => o.start());

  // Wind: looping noise through a bandpass, loudness follows airspeed.
  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer; noise.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = "bandpass"; band.frequency.value = 880; band.Q.value = 0.55;
  windGain = ctx.createGain(); windGain.gain.value = 0.0;
  noise.connect(band); band.connect(windGain); windGain.connect(ctx.destination);
  noise.start();
}

export function updateAudio(S) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const rpm = 52 + S.throttle * 96 + (S.stalled ? -9 : 0);
  engine[0].frequency.setTargetAtTime(rpm, t, 0.09);
  engine[1].frequency.setTargetAtTime(rpm / 2, t, 0.09);
  engineGain.gain.setTargetAtTime(S.mode === "flying" ? 0.028 + S.throttle * 0.05 : 0, t, 0.12);
  windGain.gain.setTargetAtTime(
    S.mode === "flying" ? Math.min(0.075, Math.max(0, (S.speed - 24)) * 0.0016) : 0, t, 0.18);
}

function tone(freq, dur, type, gain, when = 0, slideTo = null) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + when;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g); g.connect(ctx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.03);
}

// A bright two-note chime, higher for each ring threaded.
export function ringChime(n) {
  const base = 660 * Math.pow(1.059, n);
  tone(base, 0.34, "sine", 0.14);
  tone(base * 1.5, 0.46, "sine", 0.11, 0.09);
  tone(base * 2, 0.3, "triangle", 0.05, 0.18);
}

export function missBuzz() { tone(196, 0.28, "triangle", 0.09, 0, 147); }
export function stallHorn() { tone(1180, 0.22, "square", 0.035); }
export function touchdownThump(firm) {
  tone(firm ? 68 : 92, 0.32, "sine", firm ? 0.3 : 0.18, 0, 42);
}
export function crashNoise() {
  tone(120, 0.8, "sawtooth", 0.16, 0, 34);
  tone(64, 1.0, "sine", 0.3, 0, 30);
}
export function fanfare() {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, "triangle", 0.11, i * 0.14));
}

export function toggleMute() {
  muted = !muted;
  if (ctx && muted) {
    engineGain.gain.value = 0; windGain.gain.value = 0;
  }
  return muted;
}
