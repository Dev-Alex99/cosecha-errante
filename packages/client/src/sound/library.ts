import { Later, download, type Asking } from '../download.ts';
import {
  OCCASIONS,
  type Format,
  type Loop,
  type Manifest,
  type Occasion,
  type Sound,
  type SoundName,
} from './sounds.ts';
import { RECIPES, SAMPLE_RATE, STAND_IN, SYNTH, plan, synthesize } from './synth.ts';
import { Pressed } from './pressed.ts';
import type { Recipes } from './recipe.ts';
import type { Reel } from './tape.ts';

/** When some sounds are needed, and how the game makes them. */
export type Made = Parameters<Library['add']>;

/** A set of recorded sounds: what its manifest says, and the address of each file. */
export interface RecordedSet {
  manifest: Manifest;
  urls: Readonly<Record<string, string>>;
}

/** What a file may take, in ms. The music is ten times larger than any drawing: at 10 kB/s it still arrives. */
const PATIENCE = 60_000;

/** 20 ms of silence in Opus. The name of the browser does not say whether it can play it; this does. */
const PROBE =
  'data:audio/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwEAAAAAAAHVEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHGTbuMU6uEElTDZ1OsggE8TbuMU6uEHFO7a1OsggG/7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmoCrXsYMPQkBNgIRMYXZmV0GETGF2ZkSJiEA8AAAAAAAAFlSua/GuAQAAAAAAAGjXgQFzxYgAAAAAAAAAAZyBACK1nIN1bmSIgQCGhkFfT1BVU1aqg2MuoFa7hATEtACDgQIj44OEATEtAOGRn4EBtYhA53AAAAAAAGJkgRBV7oEAY6KTT3B1c0hlYWQBATgBgLsAAAAAABJUw2fRc3POY8CLY8WIAAAAAAAAAAFnyJlFo4dFTkNPREVSRIeMTGF2YyBsaWJvcHVzZ8ihRaOIRFVSQVRJT05Eh5MwMDowMDowMC4wMjgwMDAwMDAAH0O2dajngQCji4EAAIAIC+Y7I6tgoJahioEAFQAICKyzDsabgQd1ooQAzf5gHFO7a5G7j7OBALeK94EB8YIBkvCBAw==';

type Sounds = Readonly<Partial<Record<SoundName, Sound>>>;

const isSame = (a: readonly Occasion[], b: readonly Occasion[]): boolean =>
  a.length === b.length && a.every((one, i) => one === b[i]);

/** Every sound there is, and those that have already arrived. Nothing here waits for a gesture of the player. */
export class Library {
  /** Sounds, ready to be heard, by the name of their file. */
  readonly buffers = new Map<string, Pressed>();
  /** Loops, by the name of their file. */
  readonly reels = new Map<string, Reel>();
  /** What each one is like once everything has arrived. */
  readonly sounds: Partial<Record<SoundName, Sound>>;
  readonly loops: Readonly<Record<string, Loop>>;
  /** A file is here. */
  onArrive: (file: string) => void = () => {};
  private readonly set: RecordedSet | null;
  /** All the recorded files that are not here yet. */
  readonly later: Later<string>;
  /**
   * What the game makes, on its own: one sound after another, each one waiting for the page to have a moment. In a slow
   * or busy computer that takes seconds, in which the network would have nothing to do.
   */
  private readonly making: Later<typeof SYNTH | typeof STAND_IN>;
  /** Those the game makes by itself, by the file they go in. */
  private readonly made: Readonly<Record<typeof SYNTH | typeof STAND_IN, readonly SoundName[]>>;
  /**
   * Those whose code has come apart, by their moment and by the file they go in: two parts of the code may bring some for
   * the same one. They are made when their moment comes, and until then they take no memory.
   */
  private readonly apart = new Map<Occasion, Map<string, Later<string>>>();
  /** Those whose moment is over. What was still being made for them is not kept either. */
  private readonly left = new Set<Occasion>();
  /** The last moments that were asked for. */
  private occasions: readonly Occasion[] = [];
  /** The last that was said to `prepare`, until something else changes what there is. */
  private said: { occasions: readonly Occasion[]; over: readonly Occasion[]; ready: Promise<void> } | null = null;
  private readonly standIns: Sounds;
  /** The recorded ones of each moment. */
  private readonly files: Readonly<Record<string, Occasion>>;
  private readonly decoder = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  private format: Promise<Format> | null = null;
  private all = false;

  constructor(set: RecordedSet | null) {
    this.set = set;
    const recorded: Sounds = set?.manifest.sounds ?? {};
    const names = Object.keys(RECIPES) as SoundName[];
    this.made = {
      [SYNTH]: names.filter((name) => !recorded[name]),
      [STAND_IN]: names.filter((name) => recorded[name]),
    };
    this.sounds = { ...plan(this.made[SYNTH], SYNTH).sounds, ...recorded };
    this.standIns = plan(this.made[STAND_IN], STAND_IN).sounds;
    this.loops = set?.manifest.loops ?? {};
    const made = ([SYNTH, STAND_IN] as const).filter((file) => this.made[file].length > 0);
    this.making = new Later(made, async (file) => this.press(file, await synthesize(this.made[file])), PATIENCE);
    this.files = set?.manifest.files ?? {};
    this.later = new Later(Object.keys(this.files), (file, how) => this.bring(file, how), PATIENCE);
    // Nothing until its moment comes, whoever asks again for what is missing.
    void this.later.want([]);
  }

  /** The game also makes these, for a moment that may have already come. Said again, nothing changes. */
  add(occasion: Occasion, recipes: Recipes): void {
    this.said = null;
    // A recorded one takes its place.
    const names = (Object.keys(recipes) as SoundName[]).filter((name) => !this.sounds[name]);
    if (names.length === 0) return;
    const files = this.apart.get(occasion) ?? new Map<string, Later<string>>();
    const file = files.size > 0 ? `${occasion}+${files.size}` : occasion;
    Object.assign(this.sounds, plan(names, file, recipes).sounds);
    const bring = async (): Promise<void> => this.press(file, await synthesize(names, recipes));
    this.apart.set(occasion, files.set(file, new Later([file], bring, PATIENCE)));
    if (this.occasions.includes(occasion)) void this.make();
  }

  /** Those of a moment that no game brings. */
  bringNow(occasion: Occasion): void {
    this.said = null;
    void this.ask(occasion);
  }
  /** That moment is over: they take no memory until it comes again. */
  leave(occasion: Occasion): void {
    this.said = null;
    this.left.add(occasion);
    for (const [file, later] of this.apart.get(occasion) ?? []) if (this.buffers.delete(file)) later.forget(file);
  }

  /** What to play now: while a recorded sound is on its way, the one the game makes. */
  soundOf(name: SoundName): Sound | undefined {
    const sound = this.sounds[name];
    return sound && !this.buffers.has(sound.pack) ? (this.standIns[name] ?? sound) : sound;
  }

  /**
   * What is needed now, in that order, and what is over. It can be said as often as wanted: nothing is asked for twice.
   * Of what is over, only what the game makes is let go: that can be made again without asking the network for it.
   */
  prepare(occasions: readonly Occasion[], over: readonly Occasion[] = []): Promise<void> {
    // The game says it with every snapshot, and almost always the same.
    const { said } = this;
    if (said && isSame(said.occasions, occasions) && isSame(said.over, over)) return said.ready;
    this.occasions = this.all ? OCCASIONS : occasions;
    if (!this.all) for (const occasion of over) this.leave(occasion);
    const ready = Promise.all([this.make(), this.later.want(this.filesOf(this.occasions))]).then(() => {});
    this.said = { occasions, over, ready };
    return ready;
  }
  /** Everything, without waiting for its moment, whatever the game says from then on. For the tools. */
  async load(): Promise<void> {
    this.all = true;
    this.said = null;
    this.occasions = OCCASIONS;
    await Promise.all([this.make(), this.later.load(this.filesOf(OCCASIONS))]);
  }
  private async make(): Promise<void> {
    await this.making.want([SYNTH, STAND_IN]);
    // Afterwards: there is time, and one sound at a time is enough.
    for (const occasion of this.occasions) await this.ask(occasion);
  }
  private async ask(occasion: Occasion): Promise<void> {
    this.left.delete(occasion);
    for (const [file, later] of this.apart.get(occasion) ?? []) {
      // Already over: the rest of it would be made for nobody.
      if (this.left.has(occasion)) break;
      await later.want([file]);
    }
    if (this.left.has(occasion)) this.leave(occasion);
  }
  private filesOf(occasions: readonly Occasion[]): string[] {
    const files = Object.keys(this.files);
    return occasions.flatMap((occasion) => files.filter((file) => this.files[file] === occasion));
  }

  private async bring(file: string, how: Asking): Promise<void> {
    if (this.loops[file]) {
      this.reels.set(file, await this.wind(file, how));
      this.onArrive(file);
    } else await this.press(file, await this.decode(await this.download(await this.urlOf(file), how)));
  }

  private async press(file: string, wave: AudioBuffer): Promise<void> {
    const sounds = Object.values(file === STAND_IN ? this.standIns : this.sounds);
    const takes = sounds.flatMap(({ pack, takes: some }) => (pack === file ? some : []));
    this.buffers.set(file, await Pressed.of(wave, takes));
    // Not every recorded sound has another in its place: the rest may take the whole game to come.
    if (this.made[STAND_IN].every((name) => this.buffers.has(this.sounds[name]!.pack))) this.buffers.delete(STAND_IN);
    this.onArrive(file);
  }

  private async wind(file: string, how: Asking): Promise<Reel> {
    const loop = this.loops[file];
    const bytes = await this.download(await this.urlOf(file), how);
    const parts = loop.parts[await this.playable()];
    let end = 0;
    const cuts = parts.map(([size]) => [end, (end += size)] as const);
    if (bytes.byteLength !== end) throw new Error(`${file}: ${bytes.byteLength} bytes, not ${end}`);
    // A decoder keeps what it is given, so each time it gets a copy.
    return { loop, parts, decode: (part) => this.decode(bytes.slice(...cuts[part])) };
  }

  private playable(): Promise<Format> {
    return (this.format ??= this.download(PROBE)
      .then((bytes) => this.decode(bytes))
      .then(
        ({ duration }) => (duration > 0 ? 'webm' : 'm4a'),
        () => 'm4a',
      ));
  }
  private async urlOf(file: string): Promise<string> {
    return this.set!.urls[`${file}.${await this.playable()}`];
  }

  private async download(url: string, how?: Asking): Promise<ArrayBuffer> {
    return (await download(url, how)).arrayBuffer();
  }
  private decode(bytes: ArrayBuffer): Promise<AudioBuffer> {
    return this.decoder.decodeAudioData(bytes);
  }
}
