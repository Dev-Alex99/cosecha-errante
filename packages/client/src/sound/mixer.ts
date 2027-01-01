import type { Ambience } from './airs.ts';
import { fromDb, type Group, type Loop, type Scene, type Volume } from './sounds.ts';
import type { Pressed } from './pressed.ts';
import { Tape, type Reel } from './tape.ts';
import type { Voice } from './voices.ts';

/** How far everything else goes down, in dB. */
const DUCK = { soft: 3.5, hard: 7, aimed: 8 } as const;
/** The rest does not wait for a long sound to end. In seconds. */
const LONGEST_DUCK = 0.9;
/** An exponential change is 95% done after three times its constant. */
const inSeconds = (seconds: number): number => seconds / 3;
const DOWN = inSeconds(0.02),
  UP = inSeconds(0.35);
/** How long a loop takes to come in or go out: danger comes sooner than calm. In seconds. */
const FADE = { music: { night: 1.5, other: 3 }, ambience: { night: 4, other: 4 } } as const;
/** The music and the ambience when the game stops, in seconds. */
const HUSH = 0.2;
/** In times what it takes to go out: by then it is 60 dB down, and it can stop without anybody noticing. */
const GONE = 2.3;
/** A wave that starts or ends halfway clicks. */
const CUT = 0.008;

/** What is heard of the music from under the shell, in Hz: what a wall lets through. And all of it. */
const THROUGH = { beneath: 340, other: 20_000 } as const;
/** What it takes to be shut in, or to come out. In seconds. */
const SHUTS = 0.7;

/** What nothing goes over, in dB. */
const CEILING = -1.5;
const PRESS = { threshold: -4, ratio: 20 } as const;

/**
 * Leaves alone what is under the threshold and lets nothing over the ceiling. The compressor does the work, but it is
 * not exact: the curve after it is what never fails.
 */
function limiter(ctx: BaseAudioContext): { input: AudioNode; output: AudioNode } {
  const press = ctx.createDynamicsCompressor();
  press.threshold.value = PRESS.threshold;
  press.ratio.value = PRESS.ratio;
  press.knee.value = 0;
  press.attack.value = 0.001;
  press.release.value = 0.12;
  // The compressor turns up what comes out of it, by an amount the standard fixes. This takes it back.
  const undo = ctx.createGain();
  undo.gain.value = fromDb(0.6 * PRESS.threshold * (1 - 1 / PRESS.ratio));
  const ceiling = ctx.createWaveShaper();
  const top = fromDb(CEILING),
    straight = fromDb(PRESS.threshold);
  ceiling.curve = Float32Array.from({ length: 2049 }, (_, i) => {
    const x = i / 1024 - 1,
      over = (Math.abs(x) - straight) / (top - straight);
    return over <= 0 ? x : Math.sign(x) * (straight + (top - straight) * Math.tanh(over));
  });
  press.connect(undo).connect(ceiling);
  return { input: press, output: ceiling };
}

/** Turns a group down while any of what asked for it is heard: as much as the one that asked for most. */
export class Duck {
  readonly node: GainNode;
  /** The one that ends first, first. */
  private readonly holds: { id: number; db: number; until: number }[] = [];

  constructor(ctx: BaseAudioContext) {
    this.node = ctx.createGain();
  }

  private depth(at: number): number {
    let deepest = 0;
    for (let i = 0; i < this.holds.length; i++)
      if (this.holds[i].until > at) deepest = Math.max(deepest, this.holds[i].db);
    return deepest;
  }

  hold(id: number, db: number, at: number, seconds: number): void {
    const before = this.depth(at),
      until = at + seconds;
    let place = this.holds.length;
    while (place > 0 && this.holds[place - 1].until > until) place--;
    this.holds.splice(place, 0, { id, db, until });
    this.write(at, before);
  }
  release(id: number, at: number): void {
    if (!this.holds.some((h) => h.id === id && h.until > at)) return;
    const before = this.depth(at);
    for (let i = this.holds.length - 1; i >= 0; i--) if (this.holds[i].id === id) this.holds.splice(i, 1);
    this.write(at, before);
  }

  /**
   * Writes down again everything from `at` on. An exponential change starts from wherever the gain is by then. `before`:
   * how deep it was there.
   */
  private write(at: number, before: number): void {
    const { gain } = this.node,
      { holds } = this;
    while (holds.length > 0 && holds[0].until <= at) holds.shift();
    gain.cancelScheduledValues(at);
    for (let i = -1; i < holds.length; i++) {
      const when = i < 0 ? at : holds[i].until,
        depth = this.depth(when);
      // The first one always: what was there from before has just been cancelled.
      if (when === at || depth !== before) gain.setTargetAtTime(fromDb(-depth), when, depth > before ? DOWN : UP);
      before = depth;
    }
  }
}

interface Running {
  loop: Loop;
  tape: Tape;
  gain: GainNode;
  on: boolean;
}

/** Everything that sounds, from the files to the speakers. It does what it is told, at the time it is told. */
export class Mixer {
  private readonly ctx: BaseAudioContext;
  private readonly buffers: ReadonlyMap<string, Pressed>;
  private readonly whole: number;
  private readonly master: GainNode;
  private readonly volumes: Readonly<Record<Volume, GainNode>>;
  private readonly groups: Readonly<Record<Group, AudioNode>>;
  /** Everything that happens but a warning against whoever listens, which goes over it. */
  private readonly effects: Duck;
  private readonly background: readonly [Duck, Duck];
  /** Between the background and its volumes. Closed while the game is stopped: the loops go on, so none loses its beat. */
  private readonly gates: readonly [GainNode, GainNode];
  /** Over the music only. */
  private readonly wall: BiquadFilterNode;
  private readonly voices = new Map<number, { source: AudioBufferSourceNode; gain: GainNode }>();
  private readonly loops: Running[] = [];
  private readonly tapes: Promise<void>[] = [];
  /** When the loops started. All of them count from here, whenever their file arrives. */
  private origin = -1;
  private scene: Scene | null = null;
  /** What the loops of the ambience go through: shut where the biome has nothing of the meadow. */
  private readonly meadow: GainNode;
  private air: { source: AudioBufferSourceNode; gain: GainNode } | null = null;

  /**
   * `buffers`, by the name of their file, can arrive later. Without the limiter, each part can be measured alone.
   * `whole`: how many seconds a mix lasts that is not heard while it is made.
   */
  constructor(
    ctx: BaseAudioContext,
    buffers: ReadonlyMap<string, Pressed>,
    { limited = true, whole = 0 }: { limited?: boolean; whole?: number } = {},
  ) {
    this.ctx = ctx;
    this.buffers = buffers;
    this.whole = whole;
    this.master = ctx.createGain();
    const end = limited ? limiter(ctx) : null;
    if (end) end.output.connect(ctx.destination);
    this.master.connect(end?.input ?? ctx.destination);
    const volume = (): GainNode => {
      const node = ctx.createGain();
      node.connect(this.master);
      return node;
    };
    this.volumes = { music: volume(), effects: volume(), interface: volume() };
    this.effects = new Duck(ctx);
    const music = new Duck(ctx),
      ambience = new Duck(ctx);
    this.background = [music, ambience];
    const { effects } = this.volumes;
    this.effects.node.connect(effects);
    this.gates = [ctx.createGain(), ctx.createGain()];
    this.wall = ctx.createBiquadFilter();
    this.wall.type = 'lowpass';
    this.wall.frequency.value = THROUGH.other;
    music.node.connect(this.wall).connect(this.gates[0]).connect(this.volumes.music);
    ambience.node.connect(this.gates[1]).connect(effects);
    this.meadow = ctx.createGain();
    this.meadow.connect(ambience.node);
    this.groups = {
      music: music.node,
      ambience: ambience.node,
      effects: this.effects.node,
      warnings: this.effects.node,
      interface: this.volumes.interface,
    };
  }

  /** From 0 to 1, as it is heard: half is half as loud. */
  setVolume(which: Volume, value: number): void {
    this.volumes[which].gain.setTargetAtTime(value ** 2, this.ctx.currentTime, CUT);
  }
  mute(muted: boolean): void {
    this.master.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, CUT);
  }

  hush(hushed: boolean): void {
    for (const { gain } of this.gates) gain.setTargetAtTime(hushed ? 0 : 1, this.ctx.currentTime, inSeconds(HUSH));
  }

  start(voice: Voice, at = this.ctx.currentTime): void {
    const cut = this.buffers.get(voice.pack)?.cut(voice.from, voice.seconds);
    if (!cut) return;
    const { ctx } = this;
    const source = ctx.createBufferSource(),
      gain = ctx.createGain(),
      pan = ctx.createStereoPanner();
    source.buffer = cut.buffer;
    source.playbackRate.value = voice.rate;
    gain.gain.value = voice.gain;
    pan.pan.value = voice.pan;
    source
      .connect(gain)
      .connect(pan)
      .connect(voice.aimed ? this.volumes.effects : this.groups[voice.group]);
    source.start(at, cut.offset, voice.seconds);
    // Not when the next one starts: after the last one there is none.
    source.onended = () => this.voices.delete(voice.id);
    const long = voice.seconds / voice.rate;
    this.voices.set(voice.id, { source, gain });
    const seconds = Math.min(long, LONGEST_DUCK);
    if (voice.ducks) for (const duck of this.background) duck.hold(voice.id, DUCK[voice.ducks], at, seconds);
    if (voice.aimed) this.effects.hold(voice.id, DUCK.aimed, at, seconds);
  }

  stop(id: number, at = this.ctx.currentTime): void {
    const voice = this.voices.get(id);
    if (!voice) return;
    voice.gain.gain.setTargetAtTime(0, at, CUT);
    voice.source.stop(at + CUT * 6);
    for (const duck of [this.effects, ...this.background]) duck.release(id, at);
  }

  addLoop(reel: Reel, at = this.ctx.currentTime): void {
    const { ctx, whole } = this;
    const { loop } = reel;
    if (this.origin < 0) this.origin = at;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(loop.group === 'ambience' ? this.meadow : this.groups.music);
    const running = { loop, tape: new Tape(ctx, reel, gain, { origin: this.origin, whole }), gain, on: false };
    this.loops.push(running);
    this.follow(running, at);
  }

  /** With `whole`: the loops are in place, and the mix can be made. */
  async ready(): Promise<void> {
    await Promise.all(this.tapes);
  }

  setScene(scene: Scene, at = this.ctx.currentTime): void {
    if ((scene === 'beneath') !== (this.scene === 'beneath'))
      this.wall.frequency.setTargetAtTime(THROUGH[scene === 'beneath' ? scene : 'other'], at, inSeconds(SHUTS));
    this.scene = scene;
    for (const running of this.loops) this.follow(running, at);
  }

  /** One biome goes out while the other comes in. */
  surround(air: Ambience | null, at = this.ctx.currentTime): void {
    const { ctx } = this,
      fade = inSeconds(FADE.ambience.other);
    this.meadow.gain.setTargetAtTime(air && !air.meadow ? 0 : 1, at, fade);
    if (this.air) {
      this.air.gain.gain.setTargetAtTime(0, at, fade);
      this.air.source.stop(at + FADE.ambience.other * GONE);
    }
    this.air = null;
    if (!air) return;
    const source = ctx.createBufferSource(),
      gain = ctx.createGain();
    source.buffer = air.buffer;
    source.loop = true;
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(fromDb(air.gain), at, fade);
    source.connect(gain).connect(this.groups.ambience);
    source.start(at);
    this.air = { source, gain };
  }

  private follow(running: Running, at: number): void {
    const { loop, tape, gain } = running;
    const on = this.scene !== null && loop.scenes.includes(this.scene);
    if (on === running.on) return;
    running.on = on;
    const { beat } = loop;
    const when = beat > 0 ? this.origin + Math.ceil((at - this.origin) / beat) * beat : at;
    const seconds = FADE[loop.group][this.scene === 'night' ? 'night' : 'other'];
    gain.gain.cancelScheduledValues(at);
    gain.gain.setTargetAtTime(on ? fromDb(loop.gain) : 0, when, inSeconds(seconds));
    if (!on) {
      tape.halt(when + seconds * GONE);
      return;
    }
    const placed = tape.run();
    if (this.whole) this.tapes.push(placed);
  }
}
