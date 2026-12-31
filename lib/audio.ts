// Synthesized background music: Greek lyre-ish plucked Dorian melody + hand drum.
// No audio files. Starts only after a user gesture (browser autoplay policy).
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let step = 0;
let nextAt = 0;
let volume = 0.5;
let muted = false;

// D Dorian lyre line, 32 eighth-note steps (0 = rest). Frequencies in Hz.
const D4=293.66,E4=329.63,F4=349.23,G4=392,A4=440,B4=493.88,C5=523.25,D5=587.33,E5=659.25,A3=220,D3=146.83;
const MELODY=[D4,0,F4,A4, G4,0,F4,E4, D4,0,F4,G4, A4,0,G4,F4,
              E4,0,G4,B4, A4,0,G4,F4, E4,F4,G4,E4, D4,0,0,0];
const BASS=[D3,0,0,0,0,0,A3,0, D3,0,0,0,0,0,A3,0,
            D3,0,0,0,0,0,A3,0, D3,0,A3,0,D3,0,0,0];
const STEP=0.27; // ~111bpm eighths

function ensure() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || (window as any).webkitAudioContext)(); } catch { return null; }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : volume * 0.5;
    // gentle warmth
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4200;
    master.connect(lp).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function pluck(freq: number, t: number, vol: number) {
  if (!ctx || !master || !freq) return;
  // lyre pluck: triangle fundamental + sine octave, fast attack, long decay
  [[freq, 'triangle', vol], [freq * 2, 'sine', vol * 0.35], [freq * 3, 'sine', vol * 0.1]].forEach(([f, type, v]: any) => {
    const o = ctx!.createOscillator(), g = ctx!.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);
    o.connect(g).connect(master!); o.start(t); o.stop(t + 1.2);
  });
}
function drum(t: number, accent: boolean) {
  if (!ctx || !master) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(accent ? 128 : 96, t);
  o.frequency.exponentialRampToValueAtTime(52, t + 0.16);
  g.gain.setValueAtTime(accent ? 0.5 : 0.28, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
  o.connect(g).connect(master); o.start(t); o.stop(t + 0.25);
  // skin brush noise
  const len = ctx.sampleRate * 0.05, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800;
  const ng = ctx.createGain(); ng.gain.value = accent ? 0.10 : 0.05;
  src.connect(f).connect(ng).connect(master); src.start(t);
}
function schedule() {
  if (!ctx) return;
  while (nextAt < ctx.currentTime + 0.35) {
    const s = step % 32;
    pluck(MELODY[s], nextAt, 0.20);
    if (BASS[s]) pluck(BASS[s], nextAt, 0.16);
    if (s % 4 === 0) drum(nextAt, s % 8 === 0);
    else if (s % 4 === 2) drum(nextAt, false);
    step++; nextAt += STEP;
  }
}
export function startMusic() {
  const c = ensure(); if (!c || timer) return;
  step = 0; nextAt = c.currentTime + 0.06;
  schedule();
  timer = setInterval(schedule, 120);
}
export function setMusic(v: number, m: boolean) {
  volume = v; muted = m;
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : v * 0.5, ctx.currentTime, 0.05);
}
export const musicPlaying = () => !!timer;
