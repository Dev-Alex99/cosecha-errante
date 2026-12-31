import type { Sprite } from 'pixi.js';
import {
  BED_PLOTS,
  PLOTS,
  PLOTS_OPEN,
  Stage,
  TICK_RATE,
  Leg,
  type PickupView,
  type PlotView,
  type Snapshot,
} from '@ce/shared';
import { HEART_DEPTH } from '../entities/beast.ts';
import { growthOf } from '../entities/card.ts';
import { CROP_CARDS } from '../entities/index.ts';
import { CRADLE } from '../entities/upgrades/patience.ts';
import { ICE, ICE_LIGHT } from '../entities/ice.ts';
import { BED, BED_EVERY, FOREST, RICH, SOIL, VIGOR, sproutedAt } from '../entities/land.ts';
import { ticksLeft } from '../entities/waking.ts';
import type { Brambles } from './brambles.ts';
import { createStance, play, playOnce, pose } from './clips.ts';
import { Figure } from './figure.ts';
import { addSprite, type Scene } from './layers.ts';
import type { Scenery } from './scenery.ts';
import { arrived, lerp, present, type FrameData } from './moment.ts';
import type { Vigil } from './vigil.ts';
import type { Waking } from './waking.ts';

/** The first bed that a single player does not have. */
const FIRST = PLOTS_OPEN[0] / BED_PLOTS;
const HEM = play(BED.hem);
const STILL = play(CRADLE.still);
const HOLDS = play(CRADLE.holds);
/** What holds each thing that a boss left. */
const WREATH = play('wreath.opens');

/** Where each fruit of a heap goes, from the first one: every other one stays where it was when one more falls. */
const HEAP = [
  { aside: 0, down: 0, up: 0 },
  { aside: 9, down: 1, up: 0 },
  { aside: -9, down: 1, up: 0 },
  { aside: 4, down: 2, up: 7 },
  { aside: -5, down: 2, up: 7 },
  { aside: 0, down: 3, up: 14 },
  { aside: 5, down: 6, up: 0 },
  { aside: -4, down: 6, up: 0 },
  { aside: 14, down: 5, up: 0 },
  { aside: -13, down: 5, up: 0 },
] as const;

/** How many of them are drawn: one by one up to six, and from there on one more for every four. */
const heapOf = (units: number): number => Math.min(HEAP.length, units <= 6 ? units : 6 + Math.ceil((units - 6) / 4));

/** What lies behind the heart is drawn in front of it: nobody would know that it is there. */
const BEHIND_HEART = { aside: 22, up: 48 };

/** The plots with what grows in them, and the crops lying on the shell. */
export class Farm {
  private readonly soils: readonly Sprite[];
  private readonly plants: Figure[] = [];
  private readonly vigor: Figure[] = [];
  /** The dark earth under what grows with compost. */
  private readonly rich: Figure[] = [];
  private readonly pickups: Figure[] = [];
  private readonly wreaths: Figure[] = [];
  /** When each one started to open. Those that were already there have been open for long. */
  private readonly opened = new Map<number, number>();
  /** The wicker around what somebody with patience watered, whether it was there and since when it is or is not. */
  private readonly cradles: Figure[] = [];
  private readonly cradled: boolean[] = [];
  private readonly turnedAt: number[] = [];
  /** The ice over each plot, whether it was there and since when it is or is not. */
  private readonly ices: Figure[] = [];
  private readonly iced: boolean[] = [];
  private readonly icedAt: number[] = [];
  /** Whether there was something in each plot, and whether it is the forest that has made it grow. */
  private readonly planted: boolean[] = [];
  private readonly fresh: boolean[] = [];
  private leg: Leg | undefined;
  private shown = 0;
  private held = 0;
  /** The paths to the beds that open with the team, what comes up around them and how the earth of each plot breaks. */
  private readonly trails: Sprite[];
  private readonly hems: Figure[];
  private readonly breaks: Figure[];
  /** When each one of them was seen to open. */
  private readonly openedAt: number[] = [];
  /** What goes with the plants that are about to wake up. Until it arrives, only their own drawings say it. */
  waking: Waking | null = null;
  /** The same: the beast has not been at a village yet. */
  vigil: Vigil | null = null;
  /** Of the workshop: there is none until it stands. */
  brambles: Brambles | null = null;
  private readonly marker: Sprite;
  private readonly stance = createStance();
  private readonly scene: Scene;
  private readonly scenery: Pick<Scenery, 'cardAt' | 'tread' | 'forest'>;

  constructor(scene: Scene, scenery: Farm['scenery'], soils: readonly Sprite[]) {
    this.scene = scene;
    this.scenery = scenery;
    this.soils = soils;
    const { assets, layers } = scene;
    this.trails = assets.trails.map(({ x, y, steps }) => {
      const trail = addSprite(layers.soil, steps[0], 0, 0);
      trail.position.set(x, y);
      return trail;
    });
    this.hems = this.trails.flatMap(() => BED.hems.map(() => new Figure(layers, assets.sprite('px'), layers.soil)));
    this.breaks = PLOTS.map(() => new Figure(layers, assets.sprite('px')));
    // Over the paths.
    layers.soil.addChild(...soils);
    for (let i = 0; i < soils.length; i++) {
      this.plants.push(new Figure(layers, assets.sprite('px')));
      this.vigor.push(new Figure(layers, assets.sprite('px')));
      this.rich.push(new Figure(layers, assets.sprite('px')));
      this.cradles.push(new Figure(layers, assets.sprite('px')));
      this.ices.push(new Figure(layers, assets.sprite('px')));
    }
    this.marker = addSprite(layers.marks, assets.sprite('ring'));
    this.marker.scale.set(0.28);
    this.marker.visible = false;
  }

  surround(waking: Waking): void {
    this.waking = waking;
  }

  /** Somebody sees the beds from that one on open, one after another. */
  open(first: number): void {
    for (let bed = first; bed * BED_PLOTS < PLOTS.length; bed++)
      this.openedAt[bed] = this.scene.time + ((bed - first) * BED_EVERY) / TICK_RATE;
  }

  /** Ticks since a bed started to open. Those that were already there did it long ago. */
  private ageOf(bed: number): number {
    return (this.scene.time - (this.openedAt[bed] ?? -Infinity)) * TICK_RATE;
  }

  /** What each bed that opened with the team has around. */
  private drawBeds(plots: number): void {
    const { assets } = this.scene;
    for (let i = 0; i < this.trails.length; i++) {
      const bed = FIRST + i,
        { steps } = assets.trails[i],
        age = bed * BED_PLOTS < plots ? this.ageOf(bed) : -1;
      const middle = PLOTS[bed * BED_PLOTS + 1],
        trodden = age < 0 ? 0 : Math.min(steps.length, Math.floor((age / BED.trail) * steps.length) + 1);
      // The shell of a biome shows its own.
      this.scenery.tread(i, trodden);
      this.trails[i].visible = trodden > 0 && !this.scenery.cardAt(middle.x);
      if (trodden > 0) this.trails[i].texture = steps[trodden - 1];
      for (let j = 0; j < BED.hems.length; j++) {
        const { x, y, after } = BED.hems[j],
          hem = this.hems[i * BED.hems.length + j];
        this.stance.age = age - after;
        this.stance.flip = j % 2 ? -1 : 1;
        if (age < after) hem.hide();
        else pose(assets, hem, HEM, middle.x + x, middle.y + y, this.stance);
      }
    }
    this.stance.flip = 1;
  }

  /** Whether the earth of that plot is already seen: whoever plants there does not wait for it. */
  private isOpen(i: number, empty: boolean): boolean {
    const { x, y } = PLOTS[i],
      art = this.scene.assets.clip(BED.breaks),
      age = this.ageOf(Math.floor(i / BED_PLOTS)) - BED.after[i % BED_PLOTS],
      breaks = this.breaks[i];
    if (age < 0 || !playOnce(breaks, art, age, x, y, this.stance)) breaks.hide();
    breaks.depth = y + 6;
    return !empty || age >= art.timeline.blow;
  }

  /** It is woven when it appears and it comes apart with its plant. What was there from the start does neither. */
  private drawCradle(i: number, { patient, stage }: PlotView): void {
    const { assets, lights, time } = this.scene,
      { x, y } = PLOTS[i],
      cradle = this.cradles[i];
    if (this.cradled[i] !== patient) {
      this.turnedAt[i] = this.cradled[i] === undefined ? -Infinity : time;
      this.cradled[i] = patient;
    }
    const age = (time - this.turnedAt[i]) * TICK_RATE;
    this.stance.id = i;
    if (patient) {
      if (!playOnce(cradle, assets.clip(CRADLE.woven), age, x, y + 6, this.stance))
        pose(assets, cradle, stage === Stage.Restless ? HOLDS : STILL, x, y + 6, this.stance);
      // In front of the plant.
      cradle.depth = y + 6;
      lights.add(x, y, CRADLE.light);
    } else if (stage !== Stage.Empty) cradle.hide();
    else playOnce(cradle, assets.clip(CRADLE.opens), age, x, y + 6, this.stance);
  }

  /** It closes over whatever there is, and it breaks when somebody melts it. */
  private drawIce(i: number, frozen: boolean): void {
    const { assets, lights, time } = this.scene,
      { x, y } = PLOTS[i],
      ice = this.ices[i];
    if (this.iced[i] !== frozen) {
      this.icedAt[i] = this.iced[i] === undefined ? -Infinity : time;
      this.iced[i] = frozen;
    }
    const age = (time - this.icedAt[i]) * TICK_RATE;
    this.stance.id = i;
    if (frozen) {
      if (!playOnce(ice, assets.clip(ICE.grows), age, x, y + 6, this.stance))
        pose(assets, ice, ICE.block, x, y + 6, this.stance);
      lights.add(x, y, ICE_LIGHT);
    } else playOnce(ice, assets.clip(ICE.melts), age, x, y + 6, this.stance);
    // In front of everything that there is in its plot.
    ice.depth = y + 7;
  }

  private drawRich(i: number, { compost }: PlotView): void {
    const { x, y } = PLOTS[i],
      rich = this.rich[i];
    if (!compost) {
      rich.hide();
      return;
    }
    this.stance.id = i;
    pose(this.scene.assets, rich, RICH, x, y + 6, this.stance);
    rich.depth = y + 6;
  }

  /** With the false dawn everything grows at once, but it is seen to come out from the heart. */
  private noteForest({ leg }: Snapshot, plots: readonly PlotView[]): void {
    if (this.leg === leg) return;
    const comes = this.leg === Leg.LastNight && leg === Leg.Return;
    this.leg = leg;
    for (let i = 0; i < PLOTS.length; i++)
      this.fresh[i] = comes && !this.planted[i] && i < plots.length && plots[i].stage === Stage.Growing;
  }

  /** `plots`: what is seen in them, which before the beast sets off is what it will carry. */
  drawPlots(f: FrameData, plots: readonly PlotView[] = f.plots): void {
    const { hintPlot } = f,
      now = arrived(f) ? f.b : f.a,
      { content } = now;
    const { assets, lights, time, calm } = this.scene;
    this.stance.time = time;
    this.noteForest(now, plots);
    this.drawBeds(plots.length);
    this.waking?.draw(f);
    for (let i = 0; i < PLOTS.length; i++) {
      const { x, y } = PLOTS[i],
        plant = this.plants[i],
        vigor = this.vigor[i];
      if (i >= plots.length) {
        this.soils[i].visible = false;
        this.breaks[i].hide();
        plant.hide();
        vigor.hide();
        this.rich[i].hide();
        this.cradles[i].hide();
        this.ices[i].hide();
        continue;
      }
      const plot = plots[i],
        // Ticks since the forest got there.
        sprouted = this.fresh[i] ? sproutedAt(i, this.scenery.forest) : Infinity;
      this.planted[i] = plot.stage !== Stage.Empty;
      this.soils[i].visible = this.isOpen(i, plot.stage === Stage.Empty);
      this.soils[i].texture = assets.sprite(plot.stage >= Stage.Growing && sprouted >= 0 ? SOIL.wet : SOIL.dry);
      this.drawCradle(i, plot);
      this.brambles?.plot(i, plot, this.stance);
      this.drawRich(i, plot);
      this.drawIce(i, plot.frozen);
      const grown = plot.waits ? 'ripe' : sprouted < 0 ? null : growthOf(plot),
        growth = grown === 'tall' && sprouted < FOREST.sprouts ? 'sprout' : grown;
      if (growth === null) {
        plant.hide();
        vigor.hide();
        continue;
      }
      const card = CROP_CARDS[plot.crop];
      this.stance.id = i;
      const waking = this.waking?.clipOf(i, plot);
      this.stance.left = this.waking?.left[i] ?? ticksLeft(plot);
      // For whoever wants less movement, each thing it does is a pose.
      if (calm && growth === 'restless') this.stance.time = 0;
      // What is under the ice does not move.
      if (plot.frozen) this.stance.time = 0;
      const sleeps = !waking && !plot.frozen && (this.vigil?.draw(i, plot, plant, x, y, this.stance) ?? false);
      if (!sleeps) pose(assets, plant, waking ?? card.clips[growth], x, y + 6, this.stance);
      this.stance.time = time;
      plant.depth = y + 5;
      if (content && plot.stage === Stage.Growing && !plot.frozen) {
        pose(assets, vigor, VIGOR, x, y + 6, this.stance);
        vigor.depth = y + 6;
      } else vigor.hide();
      // The other one is of `waking`, and goes with its beats.
      const light = card.lights[growth];
      if (light && !sleeps && growth !== 'restless') lights.add(x, y, light);
    }
    this.marker.visible = hintPlot >= 0;
    if (hintPlot >= 0) {
      this.marker.position.set(PLOTS[hintPlot].x, PLOTS[hintPlot].y);
      this.marker.alpha = 0.55 + Math.sin(time * 6) * 0.25;
    }
  }

  drawPickups(f: FrameData): void {
    const { a, b, t } = f;
    this.shown = 0;
    this.held = 0;
    for (const p of b.pickups.values()) {
      const o = a.pickups.get(p.id);
      if (p.stays && !this.opened.has(p.id)) this.opened.set(p.id, o ? -Infinity : this.scene.time);
      if (present(f, o)) this.drawPickup(p, lerp(o?.x ?? p.x, p.x, t), lerp(o?.y ?? p.y, p.y, t));
    }
    // Whatever somebody took between the two is still there until it is seen.
    if (!arrived(f)) for (const p of a.pickups.values()) if (!b.pickups.has(p.id)) this.drawPickup(p, p.x, p.y);
    for (let i = this.shown; i < this.pickups.length; i++) this.pickups[i].hide();
    for (let i = this.held; i < this.wreaths.length; i++) this.wreaths[i].hide();
    if (this.held === 0) this.opened.clear();
  }

  /** Under what a boss left, and behind it. */
  private drawWreath(id: number, x: number, y: number, depth: number): void {
    const { assets, layers, time } = this.scene;
    const s = (this.wreaths[this.held] ??= new Figure(layers, assets.sprite('px')));
    this.held++;
    this.stance.age = (time - (this.opened.get(id) ?? -Infinity)) * TICK_RATE;
    pose(assets, s, WREATH, x, y, this.stance);
    this.stance.age = 0;
    s.depth = depth;
  }

  private drawPickup({ id, crop, units, going, stays }: PickupView, x: number, y: number): void {
    const { assets, layers } = this.scene;
    // What does not run out lies still: what bounces is what has to be picked up in time.
    this.stance.time = stays ? 0 : this.scene.time;
    this.stance.id = stays ? 0 : id;
    const { lie, last } = CROP_CARDS[crop].pickup,
      hidden = Math.abs(x) < BEHIND_HEART.aside && y <= HEART_DEPTH && y > -BEHIND_HEART.up;
    const count = heapOf(units),
      stay = count - Math.ceil((count * going) / units),
      depth = hidden ? HEART_DEPTH + 1 : y;
    if (stays) this.drawWreath(id, x, y + 3, depth - 0.5);
    for (let i = 0; i < count; i++) {
      const s = (this.pickups[this.shown] ??= new Figure(layers, assets.sprite('px')));
      this.shown++;
      const { aside, down, up } = HEAP[i];
      // Those on top go first.
      pose(assets, s, i < stay ? lie : last, x + aside, y + 3 + down - up, this.stance);
      s.depth = depth + down;
    }
  }
}
