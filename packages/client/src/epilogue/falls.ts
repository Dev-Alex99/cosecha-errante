import type { Sprite } from 'pixi.js';
import { TICK_RATE, type BiomeId, type Seeds } from '@ce/shared';
import type { Assets, ClipName } from '../art/atlas.ts';
import { SIDE } from '../art/entrance/profile.ts';
import { RAMPS } from '../art/palette.ts';
import { LANTERNS, sproutOf, type Person } from '../hill/colossus.ts';
import { tintOf } from '../hill/country.ts';
import { clamp, ease, mix } from '../hill/curves.ts';
import { LIES } from '../hill/poise.ts';
import { nightOf } from './lands.ts';
import { Last } from './last.ts';
import { FALLS, SCRIPTS } from './script.ts';

/** Where what is still green is. */
const SHOOT = 24;
/** Of a heart that has gone out. */
const COLD = tintOf(RAMPS.locust[2]);

export class Falls extends Last {
  private readonly halos: Sprite[];
  private readonly heart: Sprite | undefined;
  private readonly hope: Sprite;
  private readonly shoot: Sprite;
  private readonly sprout: ClipName;

  constructor(assets: Assets, calm: boolean, people: readonly Person[], seeds: Seeds, biome: BiomeId) {
    super(assets, calm, people, seeds, SCRIPTS.lost, nightOf(biome));
    const glow = (color: number): Sprite => {
      const s = this.kit.sprite(this.over, assets.sprite('glow'));
      s.anchor.set(0.5);
      s.roundPixels = false;
      s.blendMode = 'add';
      s.tint = color;
      return s;
    };
    this.halos = LANTERNS.map(() => glow(tintOf(RAMPS.fire[2])));
    this.hope = glow(tintOf(RAMPS.corn[4]));
    this.shoot = this.kit.sprite(this.crest);
    this.sprout = sproutOf(seeds);
    this.heart = this.growing.find(({ x }) => x === 0)?.s;
    if (this.heart) this.heart.tint = COLD;
    this.bare();
  }

  override draw(time: number, width: number, height: number): void {
    const { halts, front, rear } = FALLS;
    this.lookAt(mix(110, 60, ease(time, 0, 5)), -104, mix(1.3, 1.46, ease(time, 1, 6)));
    const ticks = this.walk(time, halts, width, height);
    // Its front gives way first, hits the ground and is thrown back a little.
    const thrown = Math.sin(clamp((time - front[1]) / 0.3) * Math.PI) * 5;
    this.lean(
      mix(this.sways(ticks, 0, time, halts), LIES, ease(time, ...rear)),
      mix(this.sways(ticks, 1.4, time, halts), LIES, ease(time, ...front)) + thrown,
    );
    this.tread(time < halts ? ticks : null, this.land.dust);
    if (time < halts) this.nod('beast.hungry', time * TICK_RATE);
    else this.nod('beast.die', (time - halts) * TICK_RATE);
    this.drawCrest(time);
    this.shine(time);
    this.raiseDust(time, front[1] - 0.1, 120, 380);
    this.raiseDust(time, rear[1] - 0.1, -SIDE.rx, 60);
    this.puffs.rest();
  }

  /** When each lantern goes out, from one side to the other. */
  private outAt(x: number): number {
    return FALLS.darkens + LANTERNS.indexOf(x) * FALLS.every;
  }

  private shine(time: number): void {
    const { halos, heart, hope, shoot, kit } = this;
    // It does not beat any more.
    if (heart) kit.wear(heart, kit.frame('heart.weak'));
    for (let i = 0; i < halos.length; i++) {
      const x = LANTERNS[i];
      halos[i].visible = time < this.outAt(x);
      halos[i].position.set(x, this.top(x) - 22);
      halos[i].scale.set(1.1);
      halos[i].alpha = 0.5;
    }
    const grown = ease(time, FALLS.sprouts, FALLS.sprouts + 0.7);
    kit.wear(shoot, grown > 0 ? kit.frame(this.sprout) : null);
    shoot.position.set(SHOOT, this.top(SHOOT) + Math.round((1 - grown) * 10));
    hope.visible = grown > 0;
    hope.position.set(SHOOT, shoot.y - 8);
    hope.scale.set(0.9 * grown);
    hope.alpha = 0.6 * grown;
  }

  protected override wornBy(clip: ClipName, x: number, time: number): ClipName {
    return clip === 'land.lit' && time >= this.outAt(x) ? 'land.lantern' : clip;
  }
  protected override doneBy(_i: number, time: number): ClipName {
    return time < FALLS.grieves ? 'farmhand.holds' : 'player.grieve';
  }
}
