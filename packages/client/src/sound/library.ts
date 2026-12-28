import type { Format, Loop, Manifest, Sound, SoundName } from './sounds.ts';
import { RECIPES, SAMPLE_RATE, STAND_IN, SYNTH, plan, synthesize } from './synth.ts';
import type { Reel } from './tape.ts';

/** A set of recorded sounds: what its manifest says, and the address of each file. */
export interface RecordedSet {
  manifest: Manifest;
  urls: Readonly<Record<string, string>>;
}

/** 20 ms of silence in Opus. The name of the browser does not say whether it can play it; this does. */
const PROBE =
  'data:audio/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwEAAAAAAAHVEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHGTbuMU6uEElTDZ1OsggE8TbuMU6uEHFO7a1OsggG/7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmoCrXsYMPQkBNgIRMYXZmV0GETGF2ZkSJiEA8AAAAAAAAFlSua/GuAQAAAAAAAGjXgQFzxYgAAAAAAAAAAZyBACK1nIN1bmSIgQCGhkFfT1BVU1aqg2MuoFa7hATEtACDgQIj44OEATEtAOGRn4EBtYhA53AAAAAAAGJkgRBV7oEAY6KTT3B1c0hlYWQBATgBgLsAAAAAABJUw2fRc3POY8CLY8WIAAAAAAAAAAFnyJlFo4dFTkNPREVSRIeMTGF2YyBsaWJvcHVzZ8ihRaOIRFVSQVRJT05Eh5MwMDowMDowMC4wMjgwMDAwMDAAH0O2dajngQCji4EAAIAIC+Y7I6tgoJahioEAFQAICKyzDsabgQd1ooQAzf5gHFO7a5G7j7OBALeK94EB8YIBkvCBAw==';
/** What to wait before asking again for a file that did not arrive, in ms. After the last one it is given up. */
const RETRIES = [2000, 8000];

type Sounds = Readonly<Partial<Record<SoundName, Sound>>>;

/** Every sound there is, and those that have already arrived. Nothing here waits for a gesture of the player. */
export class Library {
  /** Sounds, ready to be heard, by the name of their file. */
  readonly buffers = new Map<string, AudioBuffer>();
  /** Loops, by the name of their file. */
  readonly reels = new Map<string, Reel>();
  /** What each one is like once everything has arrived. */
  readonly sounds: Sounds;
  readonly loops: Readonly<Record<string, Loop>>;
  /** A file is here. */
  onArrive: (file: string) => void = () => {};
  private readonly set: RecordedSet | null;
  private readonly recorded: Sounds;
  /** Those the game makes by itself, by the file they go in. */
  private readonly made: Readonly<Record<typeof SYNTH | typeof STAND_IN, readonly SoundName[]>>;
  private readonly standIns: Sounds;
  private readonly files: readonly string[];
  /** How many do not wait for a game to start. */
  private readonly atFirst: number;
  private readonly decoder = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  private format: Promise<Format> | null = null;
  private asked = 0;
  private last: Promise<void> = Promise.resolve();

  constructor(set: RecordedSet | null) {
    this.set = set;
    const recorded = (this.recorded = set?.manifest.sounds ?? {});
    const names = Object.keys(RECIPES) as SoundName[];
    this.made = {
      [SYNTH]: names.filter((name) => !recorded[name]),
      [STAND_IN]: names.filter((name) => recorded[name]),
    };
    this.sounds = { ...plan(this.made[SYNTH], SYNTH).sounds, ...recorded };
    this.standIns = plan(this.made[STAND_IN], STAND_IN).sounds;
    this.loops = set?.manifest.loops ?? {};
    const made = ([SYNTH, STAND_IN] as const).filter((file) => this.made[file].length > 0);
    this.files = [...made, ...(set?.manifest.files ?? [])];
    this.atFirst = made.length + 1;
  }

  /** What to play now: while a recorded sound is on its way, the one the game makes. */
  soundOf(name: SoundName): Sound | undefined {
    const sound = this.sounds[name];
    return sound && !this.buffers.has(sound.pack) ? (this.standIns[name] ?? sound) : sound;
  }

  /** The first file, or all of them, one after another and in their order. Again, it only asks for what is left. */
  load(all: boolean): Promise<void> {
    const { files } = this;
    const upTo = all ? files.length : this.atFirst;
    for (const file of files.slice(this.asked, upTo)) this.last = this.last.then(() => this.bring(file));
    this.asked = Math.max(this.asked, upTo);
    return this.last;
  }

  /** The game goes on without what cannot be brought. */
  private async bring(file: string): Promise<void> {
    try {
      if (file === SYNTH || file === STAND_IN) this.buffers.set(file, await synthesize(this.made[file]));
      else if (this.loops[file]) this.reels.set(file, await this.insist(() => this.wind(file)));
      else
        this.buffers.set(file, await this.insist(async () => this.decode(await this.download(await this.urlOf(file)))));
      if (Object.values(this.recorded).every(({ pack }) => this.buffers.has(pack))) this.buffers.delete(STAND_IN);
      this.onArrive(file);
    } catch (cause) {
      console.warn(`No se pudo cargar el sonido ${file}`, cause);
    }
  }

  private async insist<T>(bring: () => Promise<T>): Promise<T> {
    for (const wait of RETRIES) {
      try {
        return await bring();
      } catch {
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
    }
    return bring();
  }

  private async wind(file: string): Promise<Reel> {
    const loop = this.loops[file];
    const bytes = await this.download(await this.urlOf(file));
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

  private async download(url: string): Promise<ArrayBuffer> {
    const answer = await fetch(url);
    if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
    return answer.arrayBuffer();
  }
  private decode(bytes: ArrayBuffer): Promise<AudioBuffer> {
    return this.decoder.decodeAudioData(bytes);
  }
}
