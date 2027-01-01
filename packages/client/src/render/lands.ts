import type { Container, Renderer, Texture } from 'pixi.js';
import { ARENA_RX, ARENA_RY, Biome, Leg, Phase, type BiomeId } from '@ce/shared';
import { SHELL_W } from '../art/land.ts';
import { paintApart } from '../art/biomes/studio.ts';
import { loadPack } from '../art/packs.ts';
import type { BiomeCard } from '../entities/biomes/biome.ts';
import { BIOME_CARDS } from '../entities/biomes/index.ts';
import { FOREST } from '../entities/land.ts';
import { LAST_SKY, MEADOW, type LastSky, type Sky } from '../entities/sky.ts';
import type { Ambience } from '../sound/airs.ts';
import { Air } from './air.ts';
import type { Arrival } from './arrival.ts';
import { Countries } from './countries.ts';
import { Crossing } from './crossing.ts';
import { rnd } from './fx.ts';
import type { Scene } from './layers.ts';
import type { FrameData } from './moment.ts';
import { Prints } from './prints.ts';
import { Props } from './props.ts';
import type { Frame, Scenery } from './scenery.ts';
import { blend } from './shade.ts';
import { RAGGED } from './surfaces.ts';
import { Terrain, type Place } from './terrain.ts';

/** The places that the meadow has kept for them, each one between what it already had. */
export interface Grounds {
  /** Under everything that is on the land. */
  land: Container;
  /** What lies on the land, and what stands on it. */
  floor: Container;
  stand: Container;
  /** The shell, over the bare one, and what is left on it. */
  shell: Container;
  tracks: Container;
}

/** So far from the heart that not even its ragged edge is on the shell. */
const COVERED = SHELL_W / 2 + RAGGED.forest + 40;
/** What it goes in the longest frame. */
const ON_TIME = 60;

const skyOf = (place: Place): Sky => (place === null ? MEADOW : BIOME_CARDS[place].sky);
const lastOf = (place: Place): LastSky => (place === null ? LAST_SKY : BIOME_CARDS[place].last);
function mix(out: Sky, from: Sky, to: Sky, part: number): void {
  out.dusk = blend(from.dusk, to.dusk, part);
  out.night = blend(from.night, to.night, part);
  out.body = blend(from.body, to.body, part);
  out.seconds = from.seconds + (to.seconds - from.seconds) * part;
}

const START: readonly BiomeId[] = [Biome.Forest],
  NONE: readonly BiomeId[] = [];
/**
 * What has to be there next: at the pass, where it may walk in the next stretch. At the last one, the forest, which comes
 * back with the Queen and is also where another journey starts.
 */
const nextOf = ({ b: { phase, leg }, comes }: FrameData): readonly BiomeId[] => {
  if (phase === Phase.Won || phase === Phase.Lost) return START;
  if (leg === Leg.Road) return NONE;
  return comes.length > 0 ? comes : START;
};

/**
 * The biomes: the land, what stands on it, what settles on the shell, what is in the air and the colour of the sky. It
 * goes from one to another as their pictures arrive, and `crossing` says which one there is at each point.
 */
export class Lands {
  readonly crossing = new Crossing();
  readonly countries: Pick<Countries, 'get' | 'want' | 'tidy'>;
  private readonly props: Props;
  private readonly prints: Prints;
  private readonly air: Air;
  private readonly flown = new Set<BiomeId>();
  /** How far from the heart the shell is that of the forest, wherever the beast is. 0 if it is not. */
  private grown = 0;
  /** How far it had already got when its pictures arrived: it still comes out of the heart. */
  private late = 0;
  private readonly scene: Scene;
  private readonly floor: Container;
  private readonly terrain: Terrain | null;
  private readonly arrival: Arrival;
  private readonly isReady = (biome: BiomeId): boolean => this.countries.get(biome) !== null;

  /** Without `terrain`, on a card that cannot draw it, the beast never leaves the meadow. */
  constructor(
    scene: Scene,
    { grounds, arrival }: Pick<Scenery, 'grounds' | 'arrival'>,
    countries: Lands['countries'],
    terrain: Terrain | null,
  ) {
    this.scene = scene;
    this.arrival = arrival;
    this.countries = countries;
    this.terrain = terrain;
    this.floor = grounds.floor;
    this.prints = new Prints(scene, grounds.floor, grounds.tracks);
    this.props = new Props(scene, grounds.floor, grounds.stand);
    this.air = new Air(scene);
    if (terrain) {
      const { land, shell, veil, glow } = terrain.planes;
      grounds.land.addChild(land);
      grounds.shell.addChild(shell);
      scene.layers.veil.addChild(veil);
      scene.lights.shine(glow);
    }
    this.arrange();
  }

  /** Those of the game, which it brings as the beast gets to each one. */
  static async open(scene: Scene, scenery: Scenery, renderer: Renderer): Promise<Countries> {
    const countries = Countries.for(scene.assets, renderer, { load: loadPack, paint: paintApart });
    scenery.lands = new Lands(scene, scenery, countries, await Terrain.make(renderer, countries.clouds, scene.calm));
    return countries;
  }

  cardAt(x: number): BiomeCard | undefined {
    const place = this.crossing.at(x);
    return place === null ? undefined : BIOME_CARDS[place];
  }

  ambienceAt(x: number): Ambience | null {
    const place = this.crossing.at(x);
    return place === null ? null : (this.countries.get(place)?.air ?? null);
  }

  skinAt(x: number, part: 'leg' | 'tail'): Texture | undefined {
    const place = this.crossing.at(x);
    return place === null ? undefined : this.countries.get(place)?.[part];
  }

  step(x: number, y: number, scroll: number): void {
    this.prints.stamp(x, y, this.crossing, scroll);
  }
  tread(bed: number, steps: number): void {
    this.terrain?.tread(bed, steps);
  }

  /** Before drawing: where the border is by now. Returns whether the beast has just begun to go into another biome. */
  walk(dt: number, f: FrameData | null, gone: number, unseen: boolean, frame: Frame, far: number, forest = 0): boolean {
    const { arrival, crossing, countries, terrain } = this,
      { time } = this.scene;
    if (!terrain) {
      arrival.step(time, f === null, null, null, true);
      return false;
    }
    // Behind the menu, the beast walks into the first one.
    const wanted = f?.biome ?? Biome.Forest;
    countries.want(wanted, f ? nextOf(f) : NONE);
    const edge = Math.abs(frame.x) + frame.width / 2;
    crossing.left = far;
    // `dt` stops while the beast looks at the sun or lies at a village, where many journeys go on.
    const place = arrival.step(time, f === null, crossing.ahead, wanted, this.isReady(wanted));
    const changes =
      place === 'go'
        ? crossing.step(dt, gone, wanted, edge, unseen, this.isReady)
        : place !== 'wait' && crossing.settle(place);
    if (this.spread(forest, unseen) || changes) this.arrange();
    countries.tidy(time, crossing.behind, crossing.ahead);
    return changes && crossing.walks;
  }

  /** The forest goes over the shell, up to `forest`. Returns whether it has just started, or is no longer there. */
  private spread(forest: number, unseen: boolean): boolean {
    const { crossing, grown, scene } = this,
      comes = forest > 0 && !crossing.crosses && crossing.behind !== Biome.Forest && this.isReady(Biome.Forest);
    if (comes && grown === 0) this.late = unseen || forest < ON_TIME || forest === Infinity ? 0 : forest;
    this.grown = comes ? Math.max(0.01, Math.min(COVERED, forest - this.late)) : 0;
    if (comes && !scene.calm && this.grown < SHELL_W / 2)
      for (let i = 0; i < FOREST.petals; i++) {
        const angle = rnd(0, Math.PI * 2),
          x = Math.cos(angle) * this.grown,
          y = Math.sin(angle) * this.grown;
        if ((x / ARENA_RX) ** 2 + (y / ARENA_RY) ** 2 < 1)
          scene.fx.add(FOREST.lifts, x, y, { vx: rnd(-20, 20), vy: rnd(-46, -18), g: 60, life: 1, from: 1, to: 1 });
      }
    return comes !== grown > 0;
  }

  /** The sky between those of the two biomes. */
  shade(sky: Sky, last: LastSky): void {
    const { behind, ahead, part } = this.crossing,
      from = lastOf(behind),
      to = lastOf(ahead);
    mix(sky, skyOf(behind), skyOf(ahead), part);
    mix(last.falls, from.falls, to.falls, part);
    mix(last.ends, from.ends, to.ends, part);
  }

  draw(f: FrameData | null, scroll: number, frame: Frame): void {
    const { crossing, terrain } = this,
      { lights, time, calm } = this.scene;
    if (!terrain || crossing.ahead === null) return;
    const { x, y, width, height } = frame;
    const left = x - width / 2,
      top = y - height / 2;
    // For whoever asked for less motion, what glitters, flows or waves stays as it is, and only the land goes by.
    terrain.draw(scroll, crossing.border, calm ? 0 : time, lights.dark, left, top, width, height, this.grown);
    this.props.draw(crossing, scroll, frame);
    this.prints.draw(f, scroll, crossing);
    this.air.draw(crossing, lights.body, left, top, width, height);
  }

  /** There is another pair of biomes, or only one. */
  private arrange(): void {
    const { crossing, countries, terrain, floor, scene } = this,
      { behind, ahead } = crossing;
    const pictures = (place: Place) => (place === null ? null : countries.get(place));
    // Until there is a biome, what only they have costs nothing.
    const { veil, emit, air } = scene.layers;
    for (const layer of [floor, veil, emit, air]) layer.visible = ahead !== null;
    if (!terrain) return;
    for (const plane of Object.values(terrain.planes)) plane.visible = ahead !== null;
    const beyond = this.grown > 0 ? Biome.Forest : ahead;
    terrain.between(behind, pictures(behind), beyond, pictures(beyond));
    for (const place of [behind, ahead])
      if (place !== null && !this.flown.has(place)) {
        this.flown.add(place);
        this.air.add(place);
      }
  }
}
