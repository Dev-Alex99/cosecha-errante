import type { Sprite } from 'pixi.js';
import { Building, TICK_RATE, worksOf, type BiomeId, type BuildingId, type Seeds, type Village } from '@ce/shared';
import type { Assets, ClipName } from '../art/atlas.ts';
import type { Person } from '../hill/colossus.ts';
import type { Sun } from '../hill/country.ts';
import { clamp, ease, mix } from '../hill/curves.ts';
import { LIES, NECK } from '../hill/poise.ts';
import { SIDE } from '../art/entrance/profile.ts';
import { dawnOf } from './lands.ts';
import { Last } from './last.ts';
import { ARRIVES, SCRIPTS } from './script.ts';

/**
 * What the group knows how to raise, which the new hill has too: where, and what is seen with each level. `BUILDING_CARDS`
 * has the same drawings.
 */
export const RAISED: Readonly<Record<BuildingId, { x: number; stages: readonly ClipName[] }>> = {
  [Building.Granary]: { x: -62, stages: ['granary.first', 'granary.second', 'granary.third'] },
  [Building.Workshop]: { x: 112, stages: ['workshop.first', 'workshop.second'] },
  [Building.Lookout]: { x: -190, stages: ['lookout.first'] },
  [Building.Seedhouse]: { x: -128, stages: ['seedhouse.first'] },
  [Building.Inn]: { x: 178, stages: ['inn.first', 'inn.second'] },
};
/** Those who come to live in it, if there is where. */
const NEIGHBOURS = [
  { x: -100, clip: 'neighbour.childCheer' },
  { x: 30, clip: 'neighbour.bakerCheer' },
] as const satisfies readonly { x: number; clip: ClipName }[];
/** Seconds in which each thing comes out of the hill, and how deep its foot is in it. */
const COMES = 0.5,
  SINKS = 8;

export class Arrives extends Last {
  private readonly sun: Sun;
  private readonly built: { s: Sprite; x: number; clip: ClipName }[] = [];
  private readonly neighbours: Sprite[] = [];

  constructor(
    assets: Assets,
    calm: boolean,
    people: readonly Person[],
    seeds: Seeds,
    biome: BiomeId,
    village: Village,
  ) {
    const land = dawnOf(biome);
    super(assets, calm, people, seeds, SCRIPTS.won, land);
    this.sun = land.sun;
    for (const [id, { x, stages }] of Object.entries(RAISED)) {
      const { level } = worksOf(village, Number(id) as BuildingId),
        clip = stages[Math.min(level, stages.length) - 1];
      // They are asked for before those of the scene (see coming.ts), but they may not come.
      if (!clip || !this.kit.frame(clip)) continue;
      const s = this.kit.sprite(this.crest);
      // Behind what grows there.
      this.crest.addChildAt(s, 0);
      this.built.push({ s, x, clip });
    }
    if (this.built.length > 0) this.neighbours = this.kit.many(NEIGHBOURS.length, this.crest);
  }

  override draw(time: number, width: number, height: number): void {
    const { halts, front, rear, grows } = ARRIVES;
    this.lookAt(
      mix(150, 40, ease(time, 0, 4.5)),
      mix(-118, -104, ease(time, 1, 4)),
      mix(1.5, 1.22, ease(time, 0.5, 5)),
    );
    this.sun.y = mix(-46, -146, ease(time, 0, 6));
    const ticks = this.walk(time, halts, width, height);
    this.lean(
      mix(this.sways(ticks, 0, time, halts), LIES, ease(time, ...rear)),
      mix(this.sways(ticks, 1.4, time, halts), LIES, ease(time, ...front)),
    );
    this.tread(time < halts ? ticks : null, this.land.dust);
    if (time < halts + 0.1) this.nod('beast.walk', ticks);
    else if (time < front[1] + 0.6) this.nod('beast.sigh', (time - halts - 0.1) * TICK_RATE);
    else this.nod('beast.doze', (time - front[1]) * TICK_RATE);
    this.grow(ease(time, ...grows));
    this.drawCrest(time);
    this.build(time);
    this.raiseDust(time, front[1] - 0.1, 120, 340);
    this.raiseDust(time, rear[1] - 0.1, -SIDE.rx, 60);
    this.puffs.rest();
  }

  /** The grass comes up over it, from its tail to its head. */
  private grow(grown: number): void {
    this.berm.visible = grown > 0.02;
    for (const { s, x } of this.slopes) {
      const k = clamp(grown * 1.6 - clamp((x + SIDE.rx) / (SIDE.rx * 2)) * 0.6);
      s.visible = k > 0;
      s.y = -LIES + Math.round(120 * (1 - k) ** 3);
    }
    const k = clamp((grown - 0.6) / 0.4);
    for (const { s } of this.mounds) {
      s.visible = k > 0;
      s.position.set(NECK.x + 8, -LIES - NECK.asleep + NECK.y + Math.round(90 * (1 - k)));
    }
  }

  private build(time: number): void {
    const { kit, built, neighbours } = this,
      { builds, every } = ARRIVES;
    for (let i = 0; i < built.length; i++) {
      const { s, x, clip } = built[i],
        k = clamp((time - builds - i * every) / COMES);
      kit.wear(s, k > 0 ? kit.frame(clip) : null);
      // It comes up from behind the edge, a little more than it should, and settles.
      s.position.set(x, this.top(x) + SINKS + Math.round((1 - k) ** 2 * s.height - Math.sin(k * Math.PI) * 4));
    }
    const since = time - builds - built.length * every - 0.2;
    for (let i = 0; i < neighbours.length; i++) {
      const { x, clip } = NEIGHBOURS[i];
      kit.wear(neighbours[i], since > 0 ? kit.frame(clip, since * TICK_RATE + i * 7) : null);
      neighbours[i].position.set(x, this.top(x));
    }
  }

  protected override doneBy(i: number, time: number): ClipName {
    if (time > ARRIVES.cheers) return 'player.cheer';
    return time > ARRIVES.front[0] ? 'farmhand.holds' : i === 0 ? 'player.restFront' : 'player.rest';
  }
}
