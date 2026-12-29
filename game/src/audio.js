// Synthesized WebAudio sound: stone rumble on pebbled ice, granite
// clacks, broom swishes, crowd swells and little UI chimes.
// No audio files — everything is generated, so the game stays offline.

let ctx = null;
let master = null;
let rumbleGain = null;
let rumbleFilter = null;
let sweepGain = null;
let muted = false;

function ensureCtx() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.9;
  master.connect(ctx.destination);
  startRumble();
  startSweepNoise();
  return ctx;
}

function noiseBuffer(seconds) {
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    last = last * 0.72 + white * 0.28; // brown-ish rumble
    data[i] = last * 2.4;
  }
  return buf;
}

function startRumble() {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(2.5);
  src.loop = true;
  rumbleFilter = ctx.createBiquadFilter();
  rumbleFilter.type = 'lowpass';
  rumbleFilter.frequency.value = 320;
  rumbleGain = ctx.createGain();
  rumbleGain.gain.value = 0;
  src.connect(rumbleFilter).connect(rumbleGain).connect(master);
  src.start();
}

function startSweepNoise() {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(1.5);
  src.loop = true;
  src.playbackRate.value = 2.6;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 2400;
  band.Q.value = 0.7;
  sweepGain = ctx.createGain();
  sweepGain.gain.value = 0;
  src.connect(band).connect(sweepGain).connect(master);
  src.start();
}

export const audio = {
  unlock() { ensureCtx(); },
  get muted() { return muted; },
  toggleMute() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 0.9;
    return muted;
  },

  // Continuous slide rumble, driven each frame by the fastest stone.
  setRumble(speed) {
    if (!ctx || !rumbleGain) return;
    const t = ctx.currentTime;
    const target = Math.min(0.5, speed * 0.11);
    rumbleGain.gain.setTargetAtTime(target, t, 0.08);
    rumbleFilter.frequency.setTargetAtTime(220 + speed * 130, t, 0.1);
  },

  setSweep(intensity) {
    if (!ctx || !sweepGain) return;
    sweepGain.gain.setTargetAtTime(Math.min(0.22, intensity * 0.22),
      ctx.currentTime, 0.05);
  },

  clack(strength) {
    if (!ensureCtx()) return;
    const t = ctx.currentTime;
    // Granite knock: a short filtered noise burst + a woody thock.
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(0.12);
    src.playbackRate.value = 3.2;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1700 + strength * 900;
    bp.Q.value = 2.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.25 + strength * 0.65, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    src.connect(bp).connect(g).connect(master);
    src.start(t);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210 + strength * 60, t);
    osc.frequency.exponentialRampToValueAtTime(95, t + 0.09);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.18 + strength * 0.3, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(og).connect(master);
    osc.start(t); osc.stop(t + 0.12);
  },

  release() {
    if (!ensureCtx()) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.09);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(g).connect(master);
    osc.start(t); osc.stop(t + 0.14);
  },

  uiClick() {
    if (!ensureCtx()) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 760;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.07, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(g).connect(master);
    osc.start(t); osc.stop(t + 0.09);
  },

  // Crowd swell when an end is scored; bigger for bigger scores.
  cheer(big = false) {
    if (!ensureCtx()) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(2.2);
    src.playbackRate.value = 1.7;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(700, t);
    bp.frequency.linearRampToValueAtTime(1150, t + 0.5);
    bp.Q.value = 0.55;
    const g = ctx.createGain();
    const peak = big ? 0.34 : 0.18;
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.45);
    g.gain.exponentialRampToValueAtTime(0.001, t + (big ? 2.1 : 1.4));
    src.connect(bp).connect(g).connect(master);
    src.start(t);
  },

  fanfare(win) {
    if (!ensureCtx()) return;
    const notes = win ? [523, 659, 784, 1047] : [392, 370, 349, 311];
    notes.forEach((freq, i) => {
      const t = ctx.currentTime + i * 0.16;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(g).connect(master);
      osc.start(t); osc.stop(t + 0.45);
    });
  },
};
