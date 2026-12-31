import { Container, type Sprite, type Texture, type TilingSprite } from 'pixi.js';
import type { BiomeId } from '@ce/shared';
import { LIP, SHELL_H, SHELL_W } from '../art/land.ts';
import type { BiomeCard } from '../entities/biomes/biome.ts';
import { BIOME_CARDS } from '../entities/biomes/index.ts';
import { LAST_SKY, MEADOW, type LastSky, type Sky } from '../entities/sky.ts';
import { Air } from './air.ts';
import type { Countries } from './countries.ts';
import { Crossing } from './crossing.ts';
import { addSprite, type Scene } from './layers.ts';
import type { Ambience } from '../sound/airs.ts';
import { Meadow } from './meadow.ts';
import type { FrameData } from './moment.ts';
import { Prints } from './prints.ts';
import { Props } from './props.ts';
import { blend } from './shade.ts';
import type { Place, Terrain } from './terrain.ts';

/** The part of the world on the screen: its middle and its size. */
export interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
}

const skyOf = (place: Place): Sky => (place === null ? MEADOW : BIOME_CARDS[place].sky);
const lastOf = (place: Place): LastSky => (place === null ? LAST_SKY : BIOME_CARDS[place].last);
function mix(out: Sky, from: Sky, to: Sky, part: number): void {
  out.dusk = blend(from.dusk, to.dusk, part);
  out.night = blend(from.night, to.night, part);
  out.body = blend(from.body, to.body, part);
  out.seconds = from.seconds + (to.seconds - from.seconds) * part;
}

/**
 * Where the beast walks: the land, what stands on it, what settles on the shell, what is in the air and the colour of the
 * sky. It goes from one biome to another as their pictures arrive, and `crossing` says which one there is at each point.
 */
export class Scenery {
  /** Between those of the two biomes. The same object in every frame. */
  readonly sky: Sky = { ...MEADOW };
  /** The same for the last night. */
  readonly last: LastSky = { falls: { ...LAST_SKY.falls }, ends: { ...LAST_SKY.ends } };
  /** The beast has begun to go into another biome in this frame. */
  begins = false;
  private readonly crossing = new Crossing();
  /** Of all the land that has gone by. */
  private scroll = 0;
  private readonly meadow: Meadow;
  private readonly props: Props;
  private readonly prints: Prints;
  private readonly air: Air;
  /** The shell of the meadow. */
  private readonly bare: Sprite;
  private readonly flown = new Set<BiomeId>();
  private readonly floor = new Container();
  private readonly scene: Scene;
  private readonly countries: Pick<Countries, 'get' | 'want'>;
  private readonly terrain: Terrain | null;
  private readonly isReady = (biome: BiomeId): boolean => this.countries.get(biome) !== null;

  /** Without `terrain`, on a card that cannot draw it, the beast never leaves the meadow. */
  constructor(scene: Scene, ground: TilingSprite, countries: Pick<Countries, 'get' | 'want'>, terrain: Terrain | null) {
    this.scene = scene;
    this.countries = countries;
    this.terrain = terrain;
    const { land, veil } = scene.layers,
      stand = new Container();
    if (terrain) land.addChild(terrain.planes.land);
    land.addChild(this.floor, stand);
    this.meadow = new Meadow(scene, ground, stand);
    this.prints = new Prints(scene, this.floor);
    this.props = new Props(scene, this.floor, stand);
    this.air = new Air(scene);
    this.bare = addSprite(new Container(), scene.assets.shell, 0, 0);
    this.bare.position.set(-SHELL_W / 2, -(SHELL_H - LIP) / 2);
    if (terrain) {
      veil.addChild(terrain.planes.veil);
      scene.lights.shine(terrain.planes.glow);
    }
    this.arrange();
  }

  /** The shell goes over whatever `layers.land` already has: the legs, the head and the tail. */
  cover(): void {
    const { land } = this.scene.layers;
    land.addChild(this.bare);
    if (this.terrain) land.addChild(this.terrain.planes.shell);
  }

  /** The border between two of them is somewhere near. */
  get crosses(): boolean {
    return this.crossing.crosses;
  }

  /** What there is at that point of the world. None on the meadow. */
  cardAt(x: number): BiomeCard | undefined {
    const place = this.crossing.at(x);
    return place === null ? undefined : BIOME_CARDS[place];
  }

  /** What is heard at that point of the world. */
  ambienceAt(x: number): Ambience | null {
    const place = this.crossing.at(x);
    return place === null ? null : (this.countries.get(place)?.air ?? null);
  }

  /** What the biome has left on a part of the beast that is at that point. */
  skinAt(x: number, part: 'leg' | 'tail'): Texture {
    const place = this.crossing.at(x);
    return (place === null ? null : this.countries.get(place))?.[part] ?? this.scene.assets[part];
  }

  /** The beast has put a foot there. */
  step(x: number, y: number): void {
    this.prints.stamp(x, y, this.crossing, this.scroll);
  }

  /** How many steps of the path to that new bed are trodden. Its own shell shows them in each biome. */
  tread(bed: number, steps: number): void {
    this.terrain?.tread(bed, steps);
  }

  /**
   * `gone`: units of land since the last frame. `unseen`: nobody has seen what happened before this one. `far`: units of
   * land until the pass.
   */
  draw(dt: number, f: FrameData | null, gone: number, unseen: boolean, frame: Frame, far: number): void {
    const { crossing, countries, terrain } = this,
      { lights, time, calm } = this.scene;
    const { x, y, width, height } = frame;
    this.scroll += gone;
    this.begins = false;
    if (terrain) {
      const wanted = f ? f.biome : null;
      if (wanted !== null) countries.want(wanted);
      const edge = Math.abs(x) + width / 2;
      crossing.left = far;
      if (crossing.step(dt, gone, wanted, edge, unseen, this.isReady)) this.arrange();
    }
    const { behind, ahead, part } = crossing,
      from = lastOf(behind),
      to = lastOf(ahead);
    mix(this.sky, skyOf(behind), skyOf(ahead), part);
    mix(this.last.falls, from.falls, to.falls, part);
    mix(this.last.ends, from.ends, to.ends, part);
    this.meadow.draw(crossing, gone, y, width, height);
    if (!terrain || crossing.ahead === null) return;
    const left = x - width / 2,
      top = y - height / 2;
    // For whoever asked for less motion, what glitters, flows or waves stays as it is, and only the land goes by.
    terrain.draw(this.scroll, crossing.border, calm ? 0 : time, lights.dark, left, top, width, height);
    this.props.draw(crossing, this.scroll, frame);
    this.prints.draw(f, this.scroll, crossing);
    this.air.draw(crossing, lights.body, left, top, width, height);
  }

  /** There is another pair of biomes, or only one. */
  private arrange(): void {
    const { crossing, countries, terrain, floor, scene } = this,
      { behind, ahead } = crossing;
    const pictures = (place: Place) => (place === null ? null : countries.get(place));
    this.begins = crossing.walks;
    this.bare.visible = behind === null;
    // Until there is a biome, what only they have costs nothing.
    const { veil, emit, air } = scene.layers;
    for (const layer of [floor, veil, emit, air]) layer.visible = ahead !== null;
    if (!terrain) return;
    for (const plane of Object.values(terrain.planes)) plane.visible = ahead !== null;
    terrain.between(behind, pictures(behind), ahead, pictures(ahead));
    for (const place of [behind, ahead])
      if (place !== null && !this.flown.has(place)) {
        this.flown.add(place);
        this.air.add(place);
      }
  }
}
