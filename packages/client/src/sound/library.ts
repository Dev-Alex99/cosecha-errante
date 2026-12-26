import type { Loop, Manifest, Sound, SoundName } from './sounds.ts';
import { SAMPLE_RATE, SYNTH, plan, synthesize } from './synth.ts';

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

/** How long the end of a loop takes to turn into its beginning, in seconds. */
const JOIN = 0.02;

/**
 * Leaves the end of a loop as what comes right before its beginning. What is lost when a file is compressed is not the
 * same on both sides, and the jump from one to the other would be a click.
 */
function join(buffer: AudioBuffer, { from, to }: Loop): void {
  const [start, end, length] = [from, to, Math.min(JOIN, from)].map((s) => Math.round(s * buffer.sampleRate));
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const wave = buffer.getChannelData(c);
    for (let i = 1; i <= length; i++) {
      const part = 1 - (i - 1) / length;
      wave[end - i] += (wave[start - i] - wave[end - i]) * part;
    }
  }
}

/** Every sound there is, and those that have already arrived. Nothing here waits for a gesture of the player. */
export class Library {
  /** By the name of their file. */
  readonly buffers = new Map<string, AudioBuffer>();
  readonly sounds: Readonly<Partial<Record<SoundName, Sound>>>;
  readonly loops: Readonly<Record<string, Loop>>;
  /** A file is here. */
  onArrive: (file: string) => void = () => {};
  private readonly set: RecordedSet | null;
  private readonly files: readonly string[];
  /** How many do not wait for a game to start. */
  private readonly atFirst: number;
  private readonly decoder = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  private extension: Promise<'webm' | 'm4a'> | null = null;
  private asked = 0;
  private last: Promise<void> = Promise.resolve();

  constructor(set: RecordedSet | null) {
    this.set = set;
    this.sounds = { ...plan().sounds, ...set?.manifest.sounds };
    this.loops = set?.manifest.loops ?? {};
    const made = Object.values(this.sounds).some(({ pack }) => pack === SYNTH);
    this.files = [...(made ? [SYNTH] : []), ...(set?.manifest.files ?? [])];
    this.atFirst = made ? 2 : 1;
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
      const buffer = file === SYNTH ? await synthesize() : await this.download(file);
      if (this.loops[file]) join(buffer, this.loops[file]);
      this.buffers.set(file, buffer);
      this.onArrive(file);
    } catch (cause) {
      console.warn(`No se pudo cargar el sonido ${file}`, cause);
    }
  }

  private async download(file: string): Promise<AudioBuffer> {
    this.extension ??= this.decode(PROBE).then(
      ({ duration }) => (duration > 0 ? 'webm' : 'm4a'),
      () => 'm4a',
    );
    const url = this.set!.urls[`${file}.${await this.extension}`];
    for (const wait of RETRIES) {
      try {
        return await this.decode(url);
      } catch {
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
    }
    return this.decode(url);
  }

  private async decode(url: string): Promise<AudioBuffer> {
    const answer = await fetch(url);
    if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
    return this.decoder.decodeAudioData(await answer.arrayBuffer());
  }
}
