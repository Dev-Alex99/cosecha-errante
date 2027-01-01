import { TICK_RATE, type Seeds } from '@ce/shared';
import type { Assets } from '../art/atlas.ts';
import { lengthOf } from '../art/timeline.ts';
import { Colossus, type Person } from '../hill/colossus.ts';
import type { Land } from '../hill/country.ts';
import { after, chance, mix } from '../hill/curves.ts';
import { PACE, SPEED, STANDS } from '../hill/poise.ts';
import type { Script } from './script.ts';

/** The moment of its walk in which it stops: its feet are under it. */
const STOPS = 28;
/** How many clouds of dust each half of it raises. */
const CLOUDS = 11;
/** Where each of those who got there stands, by how many there are. The first one is beside the heart. */
const PLACES = [-30, 74, -136, 176];

export const peopleOf = (colors: readonly number[]): Person[] =>
  colors.map((color, i) => ({ x: PLACES[i % PLACES.length], color, flip: i % 2 ? -1 : 1 }));

/** What both ends have: the last steps of the beast, and how half of it gets to the ground. */
export abstract class Last extends Colossus {
  private readonly script: Script;
  protected readonly land: Land;

  constructor(assets: Assets, calm: boolean, people: readonly Person[], seeds: Seeds, script: Script, land: Land) {
    super(assets, calm, people, seeds);
    this.script = script;
    this.land = land;
    // It has not got up here: there is nothing under it to hide.
    for (const { s } of this.tufts) s.visible = false;
  }

  /** All that is seen at that moment, on a screen of that size. */
  abstract draw(time: number, width: number, height: number): void;

  private trembles(time: number): number {
    let sum = 0;
    if (!this.calm) for (const [at, strength] of this.script.blows) sum += after(time, at, strength);
    return sum;
  }

  /** The land goes by until that moment, and its legs with it. Returns the ticks of its walk. */
  protected walk(time: number, halts: number, width: number, height: number): number {
    const left = Math.max(0, halts - time),
      // It slows down in the last half a second.
      still = left > 0.5 ? left - 0.25 : left * left,
      gone = -still * SPEED;
    this.stage(this.land, time, this.trembles(time), gone, gone, width, height);
    this.puffs.begin();
    return lengthOf(this.kit.assets.clip('limb.walk').timeline) * 8 + STOPS - still * TICK_RATE * PACE;
  }

  /** How high an end of it is while it walks: nothing, once it has stopped. */
  protected sways(ticks: number, late: number, time: number, halts: number): number {
    const fades = Math.min(1, Math.max(0, halts - time) * 2);
    return (
      STANDS + Math.sin((ticks / lengthOf(this.kit.assets.clip('limb.walk').timeline)) * Math.PI * 4 + late) * 3 * fades
    );
  }

  /** The dust of a blow along that part of it. */
  protected raiseDust(time: number, blow: number, from: number, to: number): void {
    for (let i = 0; i < CLOUDS; i++)
      this.puffs.raise(
        mix(from, to, i / (CLOUDS - 1)) + chance(i, 5) * 18,
        4 + chance(i, 6) * 8,
        (time - blow - chance(i, 9) * 0.16) * TICK_RATE,
        this.land.dust,
      );
  }

  protected bare(): void {
    this.berm.visible = false;
    for (const { s } of this.slopes) s.visible = false;
    for (const { s } of this.mounds) s.visible = false;
  }
}
