import { Container, type Sprite, type Texture, type TilingSprite } from 'pixi.js';
import { Biome, Leg, TICK_RATE, type BiomeId } from '@ce/shared';
import { LIP, SHELL_H, SHELL_W } from '../art/land.ts';
import type { BiomeCard } from '../entities/biomes/biome.ts';
import { FOREST } from '../entities/land.ts';
import { LAST_SKY, MEADOW, type LastSky, type Sky } from '../entities/sky.ts';
import { Arrival } from './arrival.ts';
import type { Grounds, Lands } from './lands.ts';
import { addSprite, type Scene } from './layers.ts';
import type { Ambience } from '../sound/airs.ts';
import { Meadow } from './meadow.ts';
import { arrived, type FrameData } from './moment.ts';

/** The part of the world on the screen: its middle and its size. */
export interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Where the beast walks: a meadow, until the biomes arrive. */
export class Scenery {
  /** Between those of the two biomes. The same object in every frame. */
  readonly sky: Sky = { ...MEADOW };
  /** The same for the last night. */
  readonly last: LastSky = { falls: { ...LAST_SKY.falls }, ends: { ...LAST_SKY.ends } };
  /** The beast has begun to go into another biome in this frame. */
  begins = false;
  /** From the opening of the page: the menu does not wait for the biomes, and the beast is not seen without them. */
  readonly arrival = new Arrival();
  /** The biomes. Null until their code arrives. */
  lands: Lands | null = null;
  readonly grounds: Grounds = {
    land: new Container(),
    floor: new Container(),
    stand: new Container(),
    shell: new Container(),
    tracks: new Container(),
  };
  /**
   * How far from the heart the forest of the last Queen has got: 0 if she is not back, and beyond everything for whoever
   * did not see it come.
   */
  forest = 0;
  private leg: Leg | undefined;
  private returnedAt = 0;
  /** Of all the land that has gone by. */
  private scroll = 0;
  private readonly meadow: Meadow;
  /** The shell of the meadow. */
  private readonly bare: Sprite;
  private readonly scene: Scene;

  constructor(scene: Scene, ground: TilingSprite) {
    this.scene = scene;
    const { land, floor, stand, tracks } = this.grounds;
    scene.layers.land.addChild(land, floor, stand);
    scene.layers.soil.addChild(tracks);
    this.meadow = new Meadow(scene, ground, stand);
    this.bare = addSprite(new Container(), scene.assets.shell, 0, 0);
    this.bare.position.set(-SHELL_W / 2, -(SHELL_H - LIP) / 2);
  }

  /** The shell goes over whatever `layers.land` already has: the legs, the head and the tail. */
  cover(): void {
    this.scene.layers.land.addChild(this.bare, this.grounds.shell);
  }

  /** Whether the beast has just gone over a pass: what there is beyond it comes in with the light. */
  opens(yes: boolean): void {
    if (this.lands) this.lands.crossing.opens = yes;
  }

  get isOpening(): boolean {
    return this.lands?.crossing.opens ?? false;
  }

  /** How much of the screen is hidden while the beast gets to its land, from 0 to 1. */
  get dark(): number {
    return this.arrival.dark;
  }

  /** The border between two of them is somewhere near. */
  get crosses(): boolean {
    return this.lands?.crossing.crosses ?? false;
  }

  /** That border is the one of that biome, which is coming in. */
  goesInto(biome: BiomeId): boolean {
    return this.crosses && this.lands?.crossing.ahead === biome;
  }

  /** What there is at that point of the world. None on the meadow. */
  cardAt(x: number): BiomeCard | undefined {
    return this.lands?.cardAt(x);
  }

  /** What is heard at that point of the world. */
  ambienceAt(x: number): Ambience | null {
    return this.lands?.ambienceAt(x) ?? null;
  }

  /** What the biome has left on a part of the beast that is at that point. */
  skinAt(x: number, part: 'leg' | 'tail'): Texture {
    return this.lands?.skinAt(x, part) ?? this.scene.assets[part];
  }

  /** The beast has put a foot there. */
  step(x: number, y: number): void {
    this.lands?.step(x, y, this.scroll);
  }

  /** How many steps of the path to that new bed are trodden. Its own shell shows them in each biome. */
  tread(bed: number, steps: number): void {
    this.lands?.tread(bed, steps);
  }

  private grow(f: FrameData | null): void {
    const { time } = this.scene,
      leg = f ? (arrived(f) ? f.b : f.a).leg : undefined;
    if (leg !== this.leg) {
      this.returnedAt = this.leg === Leg.LastNight ? time : -Infinity;
      this.leg = leg;
    }
    const seconds = time - this.returnedAt - FOREST.from / TICK_RATE;
    this.forest = leg === Leg.Return ? Math.max(0, seconds * FOREST.speed) : 0;
  }

  /**
   * `gone`: units of land since the last frame. `unseen`: nobody has seen what happened before this one. `far`: units of
   * land until the pass.
   */
  draw(dt: number, f: FrameData | null, gone: number, unseen: boolean, frame: Frame, far: number): void {
    const { lands, arrival } = this;
    this.scroll += gone;
    this.grow(f);
    this.begins = lands?.walk(dt, f, gone, unseen, frame, far, this.forest) ?? false;
    // Any of them, which is not there yet.
    if (!lands) arrival.step(this.scene.time, f === null, null, Biome.Forest, false);
    lands?.shade(this.sky, this.last);
    this.bare.visible = !lands || lands.crossing.behind === null;
    this.meadow.draw(lands?.crossing, gone, frame.y, frame.width, frame.height);
    lands?.draw(f, this.scroll, frame);
  }
}
