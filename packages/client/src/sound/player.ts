import type { Ambience, AirName } from './airs.ts';
import { GESTURES } from './audio.ts';
import type { Library } from './library.ts';
import { Mixer } from './mixer.ts';
import { VOLUMES, type Cue, type Scene, type SoundName, type Volume } from './sounds.ts';
import { ofBrowser } from '../storage.ts';
import { SAMPLE_RATE } from './synth.ts';
import { Voices, type Ask, type Refusal, type Voice } from './voices.ts';

/** Where something happens and what is known about it. Without a place, it is heard as if it were here. */
export interface From extends Pick<Ask, 'aimed' | 'shared' | 'maker' | 'late' | 'up'> {
  x?: number;
  y?: number;
}

/** What the game heard or could not hear, for `pnpm ver`. */
export type Heard =
  | { what: 'voice'; name: SoundName; voice: Voice }
  /** `unmade`: nobody has made it yet. `loading`: its file has not arrived. */
  | { what: 'refused'; name: SoundName; why: Refusal | 'unmade' | 'loading' }
  | { what: 'stop'; id: number }
  | { what: 'scene'; scene: Scene }
  | { what: 'air'; air: AirName | null };

const VOLUMES_KEY = 'ce:volumes';

/** Of the page and not of the sound, which `pnpm ver` cannot stop. In seconds. */
const now = (): number => performance.now() / 1000;

/** What the browser allows of what the game asks to hear. Before the first gesture of the player, that is nothing. */
export class Player {
  onHeard: (heard: Heard) => void = () => {};
  private readonly library: Library;
  private readonly createMixer: (ctx: AudioContext) => Mixer;
  private readonly voices = new Voices();
  private readonly volumes = savedVolumes();
  private ctx: AudioContext | null = null;
  private mixer: Mixer | null = null;
  private scene: Scene | null = null;
  private air: Ambience | null = null;
  private muted = false;
  private hushed = false;
  private x = 0;
  private y = 0;

  constructor(library: Library, createMixer = (ctx: AudioContext): Mixer => new Mixer(ctx, library.buffers)) {
    this.library = library;
    this.createMixer = createMixer;
    library.onArrive = (file) => {
      const reel = library.reels.get(file);
      if (reel) this.mixer?.addLoop(reel);
    };
    // Browsers only allow sound after a gesture, and not all of them take the same ones: with a finger, the one that
    // counts is lifting it. They can also take it away later, so it asks every time.
    for (const gesture of GESTURES) addEventListener(gesture, () => this.wake(), true);
    document.addEventListener('visibilitychange', () => {
      // The game stops being drawn, and the music alone would make no sense.
      if (document.hidden) void this.ctx?.suspend();
      else this.resume();
    });
  }

  /** There has been a gesture, which may have come before the sound. */
  wake(): void {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: SAMPLE_RATE });
      const { library } = this;
      const mixer = (this.mixer = this.createMixer(this.ctx));
      for (const which of VOLUMES) mixer.setVolume(which, this.volumes[which]);
      mixer.mute(this.muted);
      if (this.hushed) mixer.hush(true);
      for (const reel of library.reels.values()) mixer.addLoop(reel);
      if (this.scene) mixer.setScene(this.scene);
      if (this.air) mixer.surround(this.air);
    }
    if (this.ctx.state !== 'running') this.resume();
  }

  /** If the browser does not want to yet, the next gesture asks again. */
  private resume(): void {
    this.ctx?.resume().catch(() => {});
  }

  /** Whoever plays is here now. */
  listenFrom(x: number, y: number): void {
    this.x = x;
    this.y = y;
  }

  play(cue: Cue, { x = this.x, y = this.y, aimed, shared, maker, late, up }: From): void {
    const { library, ctx, mixer } = this;
    if (!ctx || cue === 'silent' || cue === 'missing') return;
    const sound = library.soundOf(cue);
    if (!sound || !library.buffers.has(sound.pack)) {
      this.onHeard({ what: 'refused', name: cue, why: sound ? 'loading' : 'unmade' });
      return;
    }
    const answer = this.voices.ask(cue, sound, now(), {
      dx: x - this.x,
      dy: y - this.y,
      aimed,
      shared,
      maker,
      late,
      up,
    });
    if (!answer) return;
    const { voice, refused, cut } = answer;
    for (const id of cut) this.stop(id);
    if (refused) this.onHeard({ what: 'refused', name: cue, why: refused });
    if (!voice) return;
    this.onHeard({ what: 'voice', name: cue, voice });
    // Asleep, everything would wait and come out at once when it wakes up.
    if (ctx.state === 'running') mixer?.start(voice);
  }

  private stop(id: number): void {
    this.onHeard({ what: 'stop', id });
    this.mixer?.stop(id);
  }

  /** Whoever made them is gone, and with them the blow they warned about. */
  silence(maker: number): void {
    for (const id of this.voices.leave(maker, now())) this.stop(id);
  }

  /** The game stops, and all that sounds in it: only the interface is heard. */
  hush(hushed: boolean): void {
    if (hushed === this.hushed) return;
    this.hushed = hushed;
    if (hushed) for (const id of this.voices.halt(now())) this.stop(id);
    this.mixer?.hush(hushed);
  }

  /** The music and the ambience follow it. */
  setScene(scene: Scene): void {
    if (scene === this.scene) return;
    this.scene = scene;
    this.onHeard({ what: 'scene', scene });
    this.mixer?.setScene(scene);
  }

  /** It can be said in every frame. */
  surround(air: Ambience | null): void {
    if (air === this.air) return;
    this.air = air;
    this.onHeard({ what: 'air', air: air && air.name });
    this.mixer?.surround(air);
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    this.mixer?.mute(this.muted);
    return this.muted;
  }

  volumeOf(which: Volume): number {
    return this.volumes[which];
  }
  /** From 0 to 1. It is remembered for the next time. */
  setVolume(which: Volume, value: number): void {
    this.volumes[which] = value;
    this.mixer?.setVolume(which, value);
    ofBrowser.write(VOLUMES_KEY, JSON.stringify(this.volumes));
  }

  /** The volumes that change something: those of what there is. */
  usedVolumes(): Volume[] {
    const { sounds, loops } = this.library;
    const groups = [...Object.values(sounds), ...Object.values(loops)].map(({ group }) =>
      group === 'warnings' || group === 'ambience' ? 'effects' : group,
    );
    return VOLUMES.filter((which) => groups.includes(which));
  }
}

/** Only what makes sense: it may come from another version, or from whoever played with it. */
function savedVolumes(): Record<Volume, number> {
  const volumes: Record<Volume, number> = { music: 1, effects: 1, interface: 1 };
  try {
    const saved = JSON.parse(ofBrowser.read(VOLUMES_KEY) ?? '{}') as Partial<Record<string, unknown>> | null;
    for (const which of VOLUMES) {
      const value = saved?.[which];
      if (typeof value === 'number' && value >= 0 && value <= 1) volumes[which] = value;
    }
  } catch {
    // As if there were nothing.
  }
  return volumes;
}
