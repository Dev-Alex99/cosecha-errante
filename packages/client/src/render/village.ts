import type { Container, Sprite } from 'pixi.js';
import { BUILDINGS, Building, Crop, asked, worksOf, type BuildingId, type Village as Rebuilt } from '@ce/shared';
import type { ClipName } from '../art/atlas.ts';
import { RAMPS, colour } from '../art/palette.ts';
import {
  BUILDING_CARDS,
  DETAILS,
  LAND,
  WANTS,
  WAY_SIGN,
  type BuildingCard,
  type Detail,
} from '../entities/buildings.ts';
import type { INN } from '../entities/inn.ts';
import { NEIGHBOURS } from '../entities/neighbours.ts';
import { RELIC_WEIGHS, WORKS_FOR, inWood } from '../entities/raising.ts';
import { createStance, pose, type Stance } from './clips.ts';
import { Figure } from './figure.ts';
import type { Rect } from './framing.ts';
import { addSprite, crisp, show, type Scene } from './layers.ts';
import type { Lodgers } from './lodgers.ts';
import { Neighbours } from './neighbours.ts';
import { Raising } from './raising.ts';
import { Rest } from './rest.ts';
import { signPlace } from './signs.ts';
import type { View } from './view.ts';
import { Walkway } from './walkway.ts';
import type { Sight } from '../sight.ts';

const KINDS = Object.values(Crop);

/** Further than this from where it stops, nothing of it is on any screen. */
const SEEN = 900;

/** How dark it is when the lamps are lit, and what they take to shine in full. */
const LIT_FROM = 0.2,
  KINDLES = 0.15;
/** Of its green, in a second. */
const GROWS = 0.25;
/**
 * What is asked for comes in when the largest letters have gone from over it, building by building from the left: seconds
 * until the first one, from each one to the next and that each one takes, and how far it rises.
 */
const ASKS = { from: 0.5, every: 0.12, takes: 0.25, rises: 5 } as const;
const EARTH = colour(RAMPS.soil[4]);

/** Of the next level of a building, from 0 to 1. */
export function partOf(village: Rebuilt, id: BuildingId): number {
  const { level, relic } = worksOf(village, id),
    next = BUILDINGS[id].levels[level];
  if (!next) return 0;
  let all = RELIC_WEIGHS,
    done = relic ? RELIC_WEIGHS : 0;
  for (const crop of KINDS) {
    const { needs, has } = asked(village, id, crop);
    all += needs;
    done += Math.min(needs, has);
  }
  return done / all;
}

/** What the next level of a building asks for, over it. */
class Wants {
  private readonly id: BuildingId;
  /** Each board and its figure, from left to right. */
  readonly sprites: Sprite[] = [];
  private readonly scene: Scene;

  constructor(scene: Scene, id: BuildingId) {
    this.scene = scene;
    this.id = id;
  }

  /** `y`: that of its roof. `here`: how much of it has come in, from 0 to 1. */
  draw(village: Rebuilt | null, x: number, y: number, here: number): void {
    const { id } = this;
    for (const one of this.sprites) one.visible = false;
    if (!village || here <= 0 || !BUILDINGS[id].levels[worksOf(village, id).level]) return;
    const top = Math.round(y - WANTS.up + (this.scene.calm ? 0 : (1 - here) * ASKS.rises));
    let at = x,
      i = 0;
    for (const crop of KINDS) if (asked(village, id, crop).needs) at -= WANTS.apart / 2;
    at = Math.round(at);
    for (const crop of KINDS) {
      const { needs, has } = asked(village, id, crop),
        board = WANTS.crops[crop];
      if (!needs || !board) continue;
      this.put(i++, board, needs - has, at, top);
      at += WANTS.apart;
    }
    this.put(i, WANTS.relic, Number(!worksOf(village, id).relic), at, top);
    for (const one of this.sprites) one.alpha = here;
  }

  private put(i: number, clip: ClipName, missing: number, x: number, y: number): void {
    const { assets, layers } = this.scene;
    const make = (): Sprite => crisp(addSprite(layers.signs, assets.sprite('px')));
    const board = (this.sprites[2 * i] ??= make()),
      count = (this.sprites[2 * i + 1] ??= make());
    show(board, assets.clip(clip).layers.body?.[0]);
    const figures = assets.clip(WANTS.count).layers.body;
    show(count, figures?.[missing > 0 ? Math.min(missing, 9) : figures.length - 1]);
    board.position.set(x, y);
    count.position.set(x, y);
  }
}

/** One of the buildings, with its board. */
class House {
  /** Levels that are seen: the last one there is comes when its last piece is in its place. */
  level = 0;
  private part = 0;
  /** Seconds since somebody handed something over. */
  private idle = Infinity;
  private readonly raising: Raising;
  private readonly sign: Figure;
  readonly wants: Wants;
  private readonly scene: Scene;
  private readonly id: BuildingId;
  private readonly card: BuildingCard;
  /** How many there are to its left. */
  private readonly turn: number;

  constructor(scene: Scene, id: BuildingId, card: BuildingCard, turn: number) {
    this.turn = turn;
    this.scene = scene;
    this.id = id;
    this.card = card;
    const nothing = scene.assets.sprite('px');
    this.raising = new Raising(scene, card.stages, card.raised ?? []);
    this.sign = new Figure(scene.layers, nothing);
    this.wants = new Wants(scene, id);
  }

  /** There is something to do there. */
  get isBusy(): boolean {
    return this.idle < WORKS_FOR;
  }

  hide(): void {
    this.raising.hide();
    this.sign.hide();
    this.wants.draw(null, 0, 0, 0);
  }

  /**
   * `lit`: how much its light shines, from 0 to 1. `clear`: for how many seconds nothing has been said over them all. True
   * when a level has just been finished.
   */
  draw(
    dt: number,
    village: Rebuilt,
    ahead: number,
    stance: Stance,
    lit: number,
    anew: boolean,
    clear: number,
  ): boolean {
    const { assets, lights } = this.scene,
      { sign, light, raised } = this.card,
      { raising } = this,
      // As if nothing had been done, until how it is done comes.
      level = raised ? worksOf(village, this.id).level : 0,
      part = raised ? partOf(village, this.id) : 0,
      x = this.card.at.x + ahead,
      { y } = this.card.at;
    this.idle = anew ? Infinity : level + part === this.part ? this.idle + dt : 0;
    this.part = level + part;
    const isDone = raising.draw(dt, level, part, x, y, stance, anew);
    this.level = raising.level;
    if (isDone) inWood.done(this.scene.fx, x, y);
    if (this.level > 0) {
      this.sign.hide();
      if (light && lit > 0) lights.add(x, y, light, 1, lit);
    } else {
      pose(assets, this.sign, sign.clip, sign.at.x + ahead, sign.at.y, stance);
      this.sign.depth = sign.at.y;
    }
    const here = Math.min(1, (clear - ASKS.from - this.turn * ASKS.every) / ASKS.takes);
    this.wants.draw(raised && !raising.ends ? village : null, x, y - raising.top, here);
    return isDone;
  }
}

/** What comes with those who stay there. */
export type Inn = typeof INN & { readonly lodgers?: Lodgers };

/** The village where the beast rests. It comes with the land, and it is as the group has left it. */
export class Village {
  private readonly land: Figure;
  private readonly green: Figure;
  private readonly houses: readonly House[];
  private readonly details: readonly { of: Detail; figures: readonly Figure[] }[];
  private readonly neighbours: Neighbours;
  private readonly lodgers: Lodgers | null;
  private readonly stance = createStance();
  private readonly scene: Scene;
  /** Where it is, on the edge of the screen, while it can be reached and is not seen. */
  private readonly sign: Figure;
  private readonly place = { x: 0, y: 0, arrow: 0 };
  private isBeside = false;
  private readonly walkway: Walkway;
  /** How green it is, and how many levels are seen. */
  private grown = 0;
  private levels = 0;
  /** It was already there in the last frame. */
  private isSeen = false;
  /** The largest letters of the screen are over it, or are about to be. */
  titled = false;
  /** Seconds since they went, once the beast has got there. */
  private clear = 0;
  private isReached = false;

  /** Of the beast, while it is there. */
  readonly rest = new Rest();

  /** In `land`: over the land, and under the beast. Its `inn` comes with those who stay there, and until then it is a ruin. */
  constructor(scene: Scene, land: Container, inn: Inn | null) {
    this.scene = scene;
    const { assets, layers } = scene;
    const nothing = assets.sprite('px');
    this.land = new Figure(layers, nothing, land);
    this.green = new Figure(layers, nothing, land);
    this.sign = new Figure(layers, nothing, layers.signs);
    this.walkway = new Walkway(scene, land);
    const cards = Object.entries({
      ...BUILDING_CARDS,
      [Building.Inn]: { ...BUILDING_CARDS[Building.Inn], ...inn?.raised },
    });
    this.houses = cards.map(
      ([id, card]) =>
        new House(scene, Number(id) as BuildingId, card, cards.filter(([, { at }]) => at.x < card.at.x).length),
    );
    this.details = DETAILS.map((of) => ({ of, figures: of.clips.map(() => new Figure(layers, nothing)) }));
    this.lodgers = inn?.lodgers ?? null;
    this.neighbours = new Neighbours(scene, inn ? [...NEIGHBOURS, inn.lives] : NEIGHBOURS);
  }

  /** It takes the place of that one, where the beast is the same as it was and so is what has been said. */
  follow({ rest, clear, isReached }: Village): void {
    Object.assign(this.rest, rest);
    this.clear = clear;
    this.isReached = isReached;
  }

  /** `ahead`: units of land until the beast is beside it. */
  draw(dt: number, village: Rebuilt | null, ahead: number, isNew: boolean): void {
    const { scene, stance, rest } = this;
    this.isBeside = village !== null && Math.abs(ahead) < 1;
    if (!village || ahead > SEEN) {
      if (this.isSeen) this.hide();
      this.isReached = false;
      return;
    }
    const anew = isNew || !this.isSeen;
    // Whoever has just come in finds it all there, unless they have still to be told where they are.
    if (isNew) this.clear = Infinity;
    this.isReached ||= isNew || this.isBeside;
    this.clear = this.titled || !this.isReached ? 0 : this.clear + dt;
    this.isSeen = true;
    stance.time = scene.time;
    const lit = Math.max(0, Math.min(1, (scene.lights.dark - LIT_FROM) / KINDLES));
    let levels = 0,
      isBusy = false,
      isDone = false;
    for (const house of this.houses) {
      if (house.draw(dt, village, ahead, stance, lit, anew, this.clear)) isDone = true;
      levels += house.level;
      isBusy ||= house.isBusy;
    }
    this.drawLand(dt, levels, ahead, anew);
    this.drawDetails(levels, ahead, lit, anew);
    this.levels = levels;
    if (isDone) this.neighbours.cheer();
    this.neighbours.draw(dt, levels, this.houses[Building.Inn].level, ahead, isBusy, rest.leaves, anew);
    this.lodgers?.draw(this.houses[Building.Inn].level, ahead, lit > 0);
    this.walkway.draw(dt, rest.lies > 0.3, lit, stance, anew);
  }

  hide(): void {
    this.isSeen = false;
    this.land.hide();
    this.green.hide();
    for (const house of this.houses) house.hide();
    for (const { figures } of this.details) for (const figure of figures) figure.hide();
    this.neighbours.hide();
    this.lodgers?.hide();
    this.walkway.hide();
    this.sign.hide();
  }

  private drawLand(dt: number, levels: number, ahead: number, anew: boolean): void {
    const { scene, stance } = this,
      { greens, at } = LAND,
      goal = greens[Math.min(levels, greens.length - 1)];
    pose(scene.assets, this.land, LAND.clip, at.x + ahead, at.y, stance);
    this.grown = anew ? goal : Math.min(goal, this.grown + dt * GROWS);
    if (this.grown === 0) {
      this.green.hide();
      return;
    }
    pose(scene.assets, this.green, LAND.green, at.x + ahead, at.y, stance);
    this.green.alpha = this.grown;
  }

  private drawDetails(levels: number, ahead: number, lit: number, anew: boolean): void {
    const { scene, stance } = this;
    for (const { of, figures } of this.details) {
      const { from, until, at } = of,
        isHere = levels >= from && (until === undefined || levels < until);
      for (let i = 0; i < figures.length; i++) {
        if (!isHere) {
          figures[i].hide();
          continue;
        }
        pose(scene.assets, figures[i], (lit > 0 && of.lit) || of.clips[i], at.x + ahead, at.y, stance);
        figures[i].depth = at.y + (of.over ?? 0) + i * 0.1;
      }
      if (!isHere) continue;
      if (lit > 0 && of.light) scene.lights.add(at.x + ahead, at.y, of.light, 1, lit);
      if (!anew && this.levels < from) scene.fx.puff(at.x + ahead, at.y - 6, EARTH, 10, 44, -24);
    }
  }

  /** Once the camera is in its place. `window`: what the screen shows. `below`: see `View`. */
  point(window: Rect, sight: Sight, below: View['below']): void {
    if (below && this.isSeen) for (const house of this.houses) below(house.wants.sprites, sight);
    const { scene, place, stance } = this,
      { clip, at, swings } = WAY_SIGN;
    if (!this.isBeside || at.x < window.left + window.width) {
      this.sign.hide();
      return;
    }
    signPlace(window, at.x, at.y, place);
    const art = scene.assets.clip(clip.clip),
      swing = scene.calm ? 0 : Math.round(Math.sin(scene.time * 5) * swings);
    // From above it is down there: the eight arrows go clockwise.
    const frame = place.arrow === 7 ? 0 : place.arrow === 1 ? 2 : 1;
    this.sign.draw(art, frame, Math.round(place.x) - swings + swing, Math.round(place.y), stance);
  }
}
