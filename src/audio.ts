// All sound is synthesised with Web Audio: no audio files.
// Music: a slow forge groove (anvil thumps, a low drone, a pentatonic hammer melody), written for Smelt.

let ctx: AudioContext | null = null;
let master: GainNode, sfxBus: GainNode, musicBus: GainNode;
const prefs = { music: localStorage.getItem('smelt.music') !== '0', sfx: localStorage.getItem('smelt.sfx') !== '0' };

function ensure(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.8; master.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.gain.value = prefs.sfx ? 0.9 : 0; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = prefs.music ? 0.32 : 0; musicBus.connect(master);
  return ctx;
}

export function unlock() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
  if (c && !musicTimer) startMusic();
}

export const getPrefs = () => ({ ...prefs });
export function setMusic(on: boolean) {
  prefs.music = on; localStorage.setItem('smelt.music', on ? '1' : '0');
  if (ctx) musicBus.gain.setTargetAtTime(on ? 0.32 : 0, ctx.currentTime, 0.1);
}
export function setSfx(on: boolean) {
  prefs.sfx = on; localStorage.setItem('smelt.sfx', on ? '1' : '0');
  if (ctx) sfxBus.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.05);
}

let noiseBuf: AudioBuffer | null = null;
function noise(c: AudioContext) {
  if (noiseBuf) return noiseBuf;
  noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}

function env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

// A metallic ring: inharmonic partials with fast decay.
function ring(bus: GainNode, t: number, f: number, vol: number, decay: number) {
  const c = ctx!;
  for (const [mult, amp] of [[1, 1], [2.76, 0.5], [5.4, 0.25], [8.93, 0.12]]) {
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f * mult;
    const g = c.createGain(); env(g, t, vol * amp, 0.002, decay / mult ** 0.5);
    o.connect(g).connect(bus); o.start(t); o.stop(t + decay + 0.05);
  }
}

function thud(bus: GainNode, t: number, vol: number, f = 90) {
  const c = ctx!;
  const o = c.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(f * 1.8, t); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.18);
  const g = c.createGain(); env(g, t, vol, 0.004, 0.25);
  o.connect(g).connect(bus); o.start(t); o.stop(t + 0.3);
  const n = c.createBufferSource(); n.buffer = noise(c);
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.8;
  const ng = c.createGain(); env(ng, t, vol * 0.35, 0.002, 0.06);
  n.connect(bp).connect(ng).connect(bus); n.start(t); n.stop(t + 0.1);
}

export function sfx(kind: 'slide' | 'fuse' | 'spawn' | 'tier' | 'smash' | 'lose' | 'win' | 'click', tier = 1) {
  const c = ensure(); if (!c || !prefs.sfx) return;
  const t = c.currentTime + 0.005;
  switch (kind) {
    case 'slide': {
      const n = c.createBufferSource(); n.buffer = noise(c);
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(400, t + 0.09);
      const g = c.createGain(); env(g, t, 0.12, 0.01, 0.08);
      n.connect(f).connect(g).connect(sfxBus); n.start(t); n.stop(t + 0.12);
      break;
    }
    case 'fuse': ring(sfxBus, t, 330 * 2 ** ((tier - 1) / 5), 0.18, 0.6); thud(sfxBus, t, 0.25, 110); break;
    case 'spawn': ring(sfxBus, t, 1400, 0.04, 0.12); break;
    case 'click': ring(sfxBus, t, 1100, 0.06, 0.1); break;
    case 'tier':
      [0, 4, 7, 12].forEach((s, i) => ring(sfxBus, t + i * 0.09, 392 * 2 ** (s / 12), 0.16, 1.1));
      break;
    case 'smash': thud(sfxBus, t, 0.6, 70); ring(sfxBus, t, 180, 0.2, 0.5); break;
    case 'lose': [0, -3, -7].forEach((s, i) => ring(sfxBus, t + i * 0.22, 220 * 2 ** (s / 12), 0.16, 1.2)); break;
    case 'win': [0, 4, 7, 12, 16, 19].forEach((s, i) => ring(sfxBus, t + i * 0.08, 523 * 2 ** (s / 12), 0.14, 1.4)); break;
  }
}

// ---- music ----
let musicTimer = 0;
let step = 0;
let nextTime = 0;
const BPM = 86;
const STEP = 60 / BPM / 2; // eighth notes
// Am – F – C – G loop in a dorian-ish pentatonic; one bar = 8 steps
const ROOTS = [57, 53, 48, 55];
const MELODY = [
  [69, -1, 72, -1, 76, -1, 74, 72], [69, -1, -1, 67, 69, -1, 72, -1],
  [67, -1, 72, -1, 74, 76, -1, 74], [71, -1, 67, -1, 62, -1, 64, -1],
  [76, -1, 74, 72, 69, -1, 72, -1], [65, -1, 69, -1, 72, -1, 69, -1],
  [72, -1, 76, -1, 79, -1, 76, 74], [74, -1, 71, -1, 67, -1, -1, -1],
];
const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);

function scheduleStep(t: number, s: number) {
  const c = ctx!;
  const bar = Math.floor(s / 8) % 8;
  const pos = s % 8;
  const root = ROOTS[bar % 4];
  // anvil groove
  if (pos === 0 || pos === 4) thud(musicBus, t, 0.5, 70);
  if (pos === 2 || pos === 6) ring(musicBus, t, 2200, 0.025, 0.15);
  if (pos === 7 && bar % 2 === 1) ring(musicBus, t, 2600, 0.02, 0.1);
  // drone pad at bar start
  if (pos === 0) {
    for (const m of [root - 12, root, root + 7]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05, t + 0.4); g.gain.linearRampToValueAtTime(0.0001, t + STEP * 8);
      o.connect(lp).connect(g).connect(musicBus); o.start(t); o.stop(t + STEP * 8 + 0.05);
    }
  }
  // melody plays every other cycle so the loop breathes
  const cycle = Math.floor(s / 64);
  const note = MELODY[bar][pos];
  if (cycle % 2 === 1 && note > 0) ring(musicBus, t, mtof(note), 0.07, 0.9);
}

function startMusic() {
  const c = ctx!;
  nextTime = c.currentTime + 0.1;
  musicTimer = window.setInterval(() => {
    if (c.state !== 'running') return;
    while (nextTime < c.currentTime + 0.25) {
      scheduleStep(nextTime, step++);
      nextTime += STEP;
    }
  }, 50);
}

document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend(); else { ctx.resume(); nextTime = ctx.currentTime + 0.1; }
});
