/** Efectos sintetizados: sin archivos que descargar. El contexto nace con el primer gesto del usuario. */
let ctx: AudioContext | null = null;
let master: GainNode;
let noiseBuf: AudioBuffer;
const lastPlayed = new Map<string, number>();

export function unlockAudio(): void {
  if (ctx) {
    void ctx.resume();
    return;
  }
  ctx = new AudioContext({ latencyHint: 'interactive' });
  const limiter = ctx.createDynamicsCompressor();
  master = ctx.createGain();
  master.gain.value = 0.35;
  master.connect(limiter).connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

function env(vol: number, dur: number, at: number): GainNode {
  const g = ctx!.createGain();
  g.gain.setValueAtTime(vol, at);
  g.gain.exponentialRampToValueAtTime(0.001, at + dur);
  g.connect(master);
  return g;
}
function tone(type: OscillatorType, from: number, to: number, dur: number, vol: number, delay = 0): void {
  const at = ctx!.currentTime + delay,
    o = ctx!.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + dur);
  o.connect(env(vol, dur, at));
  o.start(at);
  o.stop(at + dur);
}
function hiss(freq: number, dur: number, vol: number, to = freq): void {
  const at = ctx!.currentTime,
    s = ctx!.createBufferSource(),
    f = ctx!.createBiquadFilter();
  s.buffer = noiseBuf;
  f.type = 'bandpass';
  f.Q.value = 0.8;
  f.frequency.setValueAtTime(freq, at);
  f.frequency.exponentialRampToValueAtTime(to, at + dur);
  s.connect(f).connect(env(vol, dur, at));
  s.start(at, Math.random() * 0.2, dur);
}

const SFX = {
  shoot: () => {
    hiss(1800, 0.06, 0.25);
    tone('square', 520, 240, 0.05, 0.08);
  },
  burst: () => {
    for (let i = 0; i < 4; i++) tone('square', 700 - i * 60, 300, 0.05, 0.12, i * 0.025);
  },
  flame: () => hiss(500, 0.4, 0.9, 1800),
  boom: () => {
    hiss(300, 0.45, 1.3, 60);
    tone('sine', 150, 35, 0.4, 1);
  },
  hit: () => tone('triangle', 320, 140, 0.06, 0.3),
  kill: () => {
    tone('square', 260, 60, 0.16, 0.2);
    hiss(900, 0.1, 0.3);
  },
  plant: () => tone('sine', 220, 330, 0.09, 0.4),
  water: () => {
    hiss(2600, 0.18, 0.3, 1200);
    tone('sine', 700, 1000, 0.08, 0.12);
  },
  harvest: () => [523, 659, 784].forEach((f, i) => tone('triangle', f, f, 0.12, 0.3, i * 0.05)),
  pickup: () => tone('triangle', 880, 1320, 0.07, 0.2),
  feed: () => {
    tone('sine', 110, 70, 0.35, 0.8);
    hiss(400, 0.15, 0.4, 200);
  },
  awaken: () => {
    tone('sawtooth', 90, 240, 0.45, 0.35);
    hiss(700, 0.35, 0.5, 200);
  },
  hurt: () => {
    tone('sawtooth', 240, 80, 0.18, 0.35);
    hiss(500, 0.1, 0.4);
  },
  down: () => tone('sawtooth', 300, 50, 0.7, 0.35),
  revive: () => [392, 523, 784].forEach((f, i) => tone('triangle', f, f, 0.2, 0.3, i * 0.09)),
  heart: () => tone('sine', 80, 45, 0.25, 0.9),
  slam: () => {
    tone('sine', 110, 30, 0.35, 1);
    hiss(200, 0.25, 0.9, 60);
  },
  eaten: () => hiss(1500, 0.2, 0.5, 500),
  dash: () => hiss(900, 0.14, 0.35, 2400),
  night: () => {
    tone('sawtooth', 98, 92, 1.5, 0.22);
    tone('sawtooth', 147, 138, 1.5, 0.16, 0.2);
  },
  dawn: () => [392, 494, 587, 784].forEach((f, i) => tone('triangle', f, f, 0.5, 0.22, i * 0.13)),
};
/**
 * What a card says of a sound. If there is none, whether it is on purpose (`silent`) or nobody has made it yet
 * (`missing`).
 */
export type Cue = keyof typeof SFX | 'silent' | 'missing';

let listener: (name: Cue) => void = () => {};
/** For `pnpm ver`, which writes down every sound. */
export function onPlay(listen: typeof listener): void {
  listener = listen;
}

export function play(name: Cue): void {
  if (!ctx || name === 'silent' || name === 'missing') return;
  // Diez golpes en el mismo instante suenan a ruido: como mucho uno cada 35 ms por tipo.
  // The page's clock and not the audio one, which `pnpm ver` cannot stop.
  const now = performance.now();
  if (now - (lastPlayed.get(name) ?? -Infinity) < 35) return;
  lastPlayed.set(name, now);
  listener(name);
  if (ctx.state === 'running') SFX[name]();
}
export function toggleMute(): boolean {
  if (!ctx) return false;
  master.gain.value = master.gain.value > 0 ? 0 : 0.35;
  return master.gain.value === 0;
}
