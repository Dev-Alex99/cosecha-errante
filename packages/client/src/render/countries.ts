import { BufferImageSource, Rectangle, Texture, type Renderer, type TextureSource } from 'pixi.js';
import { Biome, type BiomeId } from '@ce/shared';
import type { Assets, ClipName } from '../art/atlas.ts';
import type { Stamps } from '../art/biomes/country.ts';
import { ANNEX } from '../art/biomes/places.ts';
import type { paintApart } from '../art/biomes/studio.ts';
import type { BiomePack } from '../art/drawing.ts';
import { ROOTS } from '../art/land.ts';
import type { loadPack } from '../art/packs.ts';
import type { Picture } from '../art/pixels.ts';
import { Later } from '../download.ts';
import type { BiomeCard } from '../entities/biomes/biome.ts';
import { BIOME_CARDS } from '../entities/biomes/index.ts';
import { bufferOf, type Ambience } from '../sound/airs.ts';
import type { Ground } from './terrain.ts';

/** A biome that can already be shown. */
export interface Country extends Ground {
  card: BiomeCard;
  /** Of the beast, after a while there. */
  leg: Texture;
  tail: Texture;
  air: Ambience;
}

/** Seconds that one stays after the last time it was seen: something of it may still be flying. */
export const LINGERS = 10;
const NONE: readonly BiomeId[] = [];
/** Ms. A frame, even on a slow screen. */
const BREATHER = 30;

function sourceOf({ width, height, data }: Picture): TextureSource {
  const source = new BufferImageSource({
    resource: new Uint8Array(data.buffer),
    width,
    height,
    format: 'rgba8unorm',
    // As it is: in what the shaders draw, the opacity is a number to read, and in the rest there is all of it or none.
    // With 'no-premultiply-alpha' each sprite of here would be a draw call of its own.
    alphaMode: 'premultiplied-alpha',
    scaleMode: 'nearest',
  });
  // As in atlas.ts: what is not seen for a minute stays.
  source.autoGarbageCollect = false;
  return source;
}

/** What there is on the shell of that biome besides its colours. */
export function stampsOf({ small, rim, fixed }: BiomeCard, assets: Pick<Assets, 'stamps'>): Stamps {
  const cut = (clip: ClipName) => assets.stamps(clip);
  return {
    fixed: [{ stamp: cut(ROOTS)[0], x: 0, y: 6 }].concat(
      fixed.flatMap(({ clip, pick, places }) => places.map(({ x, y }) => ({ stamp: cut(clip)[pick], x, y }))),
    ),
    small: small.map(([clip, many]) => ({ many, stamps: cut(clip) })),
    rim: cut(rim),
  };
}

interface Means {
  load: typeof loadPack;
  paint: typeof paintApart;
  /** To the graphics card. */
  send: (source: TextureSource) => void;
}

/**
 * The biomes of this game: each one is brought, painted and sent to the graphics card when the beast is to walk there.
 * Nobody waits for any of them. The one that is left behind is let go: with its drawings, each one is many megabytes.
 */
export class Countries {
  /** What everything that moves over a surface comes from. Empty until the first biome arrives. */
  readonly clouds = sourceOf({ width: 256, height: 256, data: new Uint8ClampedArray(256 * 256 * 4) });
  private readonly later: Later<BiomePack>;
  private readonly ready = new Map<BiomeId, Country>();
  /** Those of `ready`, with what each one has in the graphics card and the last time that it was needed. */
  private readonly seen: { id: BiomeId; at: number; drawings: TextureSource; painted: TextureSource[] }[] = [];
  private wanted: readonly BiomePack[] = [];
  private now: BiomeId | null = null;
  private next: readonly BiomeId[] = [];
  /** The drawings that are in the graphics card. If the rest fails, only the rest is tried again. */
  private readonly drawn = new Map<BiomeId, TextureSource>();
  private cloudy = false;
  /** Between one picture and the next that goes to the graphics card: each one, in a frame of its own. */
  breathe = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, BREATHER));
  private readonly assets: Assets;
  private readonly means: Means;

  constructor(assets: Assets, means: Means) {
    this.assets = assets;
    this.means = means;
    const ids = Object.values(Biome);
    this.later = new Later(
      ids.map((id) => BIOME_CARDS[id].pack),
      async (pack, how) => {
        for (const id of ids) if (BIOME_CARDS[id].pack === pack) await this.bring(id, pack, how);
      },
    );
  }

  static for(assets: Assets, renderer: Renderer, means: Omit<Means, 'send'>): Countries {
    return new Countries(assets, { ...means, send: (source) => renderer.texture.initSource(source) });
  }

  /** Something was given up because the server no longer has it. */
  set onGone(tell: () => void) {
    this.later.onGone = tell;
  }

  get(id: BiomeId): Country | null {
    return this.ready.get(id) ?? null;
  }

  /** What is heard in each of those that are here. */
  airs(): Ambience[] {
    return [...this.ready.values()].map(({ air }) => air);
  }

  /** The beast walks there now, and later in one of `next`, the most likely first. It can be said in every frame. */
  want(id: BiomeId, next: readonly BiomeId[] = NONE): void {
    if (this.now === id && this.next === next) return;
    this.now = id;
    this.next = next;
    this.wanted = [id, ...next].map((one) => BIOME_CARDS[one].pack);
    void this.later.want(this.wanted);
  }

  /** Lets go of those that are neither wanted nor on the screen, where there are `behind` and `ahead`. In every frame. */
  tidy(time: number, behind: BiomeId | null, ahead: BiomeId | null): void {
    for (let i = this.seen.length - 1; i >= 0; i--) {
      const one = this.seen[i],
        { id } = one;
      if (id === behind || id === ahead || id === this.now || this.next.includes(id) || one.at === -1) one.at = time;
      else if (time - one.at > LINGERS) {
        this.seen.splice(i, 1);
        this.leave(one);
      }
    }
  }

  private leave({ id, drawings, painted }: Countries['seen'][number]): void {
    this.ready.delete(id);
    this.assets.drop(drawings);
    this.drawn.delete(id);
    for (const source of painted) source.destroy();
    // If the beast comes back here, it is asked for again.
    this.later.forget(BIOME_CARDS[id].pack);
  }

  /** Asks again for what was given up. Resolves once there is nothing else to wait for. */
  load(): Promise<void> {
    return this.later.load(this.wanted);
  }

  private async bring(id: BiomeId, pack: BiomePack, how: Parameters<Means['load']>[1] = {}): Promise<void> {
    const { assets, means } = this,
      card = BIOME_CARDS[id];
    let drawings = this.drawn.get(id);
    if (!drawings) {
      drawings = assets.add(await means.load(pack, how));
      means.send(drawings);
      this.drawn.set(id, drawings);
    }
    const { air: name, gain, meadow } = card.ambience;
    const order = { biome: id, stamps: stampsOf(card, assets), air: name };
    const { land, shell, clouds, wave } = await means.paint(order, how.signal);
    if (!this.cloudy) {
      this.clouds.resource.set(clouds.data);
      this.clouds.update();
      this.cloudy = true;
    }
    const sources = [land, shell].map(sourceOf);
    for (const source of sources) {
      await this.breathe();
      means.send(source);
    }
    const [ground, coat] = sources;
    const part = ({ at, width, height }: (typeof ANNEX)['leg' | 'tail']): Texture =>
      new Texture({ source: coat, frame: new Rectangle(at.x, at.y, width, height) });
    this.seen.push({ id, at: -1, drawings, painted: sources });
    this.ready.set(id, {
      card,
      land: ground,
      shell: coat,
      leg: part(ANNEX.leg),
      tail: part(ANNEX.tail),
      air: { name, buffer: bufferOf(wave), gain, meadow },
    });
  }
}
