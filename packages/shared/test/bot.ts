import {
  BEAST,
  BUILDINGS,
  Btn,
  CHILI_CONE,
  CROPS,
  Crop,
  ENEMIES,
  EnemyKind,
  Leg,
  MOUTH,
  Nest,
  PLOTS,
  QUEEN,
  Stage,
  WAY,
  isStop,
  sec,
  wanted,
  type CropKind,
  type Enemy,
  type Player,
  type PlayerInput,
  type World,
} from '../src/index.ts';
import { hypot, isWithin } from '../src/hypot.ts';
import { berth, burns, dangerAt, fearsFire, isDeaf } from './bosses.ts';
import { isCold, isEmber, isShut, outOf } from './ember.ts';
import { isHidden, isHunger } from './hunger.ts';
import { isLaid, isQueen, outOfWay } from './queen.ts';
import { nextWork } from './errand.ts';
import { reaches, standFor } from './reach.ts';
import { wayTo } from './walk.ts';

/** Whether it is a nest that still has everything inside. */
export const canBeBroken = ({ kind, state }: Enemy): boolean => kind === Nest.Nest && state === 'shut';

/** What a beginner has in mind, until the next time they look at the farm. */
interface Mind {
  /** Tick of the next look. */
  next: number;
  /** 2 when the bar of the food blinks, 1 when there is room for a good meal. */
  hungry: number;
  siege: boolean;
  /** The one they are going to, or -1. */
  plot: number;
}

/**
 * Ticks between two looks at the farm, give or take a third: in the middle, whatever they were going for may be done
 * already. Always the same, they would fall in step with the plants, and then all the games are lost or won together.
 */
const LOOK = sec(1.5);
/** After doing something themselves they look for the next thing sooner. */
const NEXT = sec(0.5);

/**
 * People in their first game, who neither talk nor share anything out. What they do worse than `botInput` alone:
 * - each one goes for the closest thing to do. They see where the others are but not where they are going, so two often
 *   go for the same plant, or for the mouth, and one has walked for nothing;
 * - they only notice that a plant is about to wake up when it is close, so others do;
 * - all of them go to the heart when it is bitten, and nobody is left on the farm;
 * - they notice all that late, and aim worse.
 */
export class Beginners {
  private readonly minds = new Map<number, Mind>();
  private readonly random: () => number;

  constructor(random: () => number) {
    this.random = random;
  }

  input(w: World, p: Player, seq: number): PlayerInput {
    let mind = this.minds.get(p.id);
    // Each one looks at their own moment.
    if (!mind)
      this.minds.set(
        p.id,
        (mind = { next: w.tick + Math.floor(this.random() * LOOK), hungry: 0, siege: false, plot: -1 }),
      );
    if (w.tick >= mind.next) {
      const units = w.stock.reduce((a, b) => a + b);
      mind.next = w.tick + Math.round(LOOK * (2 / 3 + (this.random() * 2) / 3));
      const fed = isTaken(w, p, MOUTH.x, MOUTH.y, MOUTH.r);
      mind.hungry = fed ? 0 : w.food < 20 && units > 0 ? 2 : w.food < BEAST.foodMax - 30 && units > 2 ? 1 : 0;
      mind.siege = isBitten(w);
      mind.plot = toDo(w, p, true);
    }
    const input = botInput(w, p, seq, 30, mind);
    if (input.buttons & Btn.Interact) mind.next = Math.min(mind.next, w.tick + NEXT);
    return input;
  }
}

/** How far a beginner notices that a plant is about to wake up. */
const NOTICES = 90;

/** Whether there is something that breaks a nest. */
const canBreak = ({ stock }: World): boolean => stock[Crop.Chili] > 0 || stock[Crop.Pumpkin] > 0;

/** Whether something bites the heart. These two stay there for as long as they live, and the farm cannot wait for that. */
const isBitten = (w: World): boolean => w.enemies.some((e) => isWithin(e.x, e.y, 45) && !isEmber(e) && !isHunger(e));

/** Whether somebody else is already there. */
function isTaken(w: World, p: Player, x: number, y: number, r: number): boolean {
  for (const o of w.players.values())
    if (o !== p && !o.absent && isWithin(o.mover.x - x, o.mover.y - y, r)) return true;
  return false;
}

/** The plot to go to, or -1. Without talking, each one keeps to some of them; a beginner, to none. */
function toDo(w: World, p: Player, beginner: boolean): number {
  const { x, y } = p.mover;
  let turn = 0;
  for (const id of w.players.keys()) {
    if (id === p.id) break;
    turn++;
  }
  let planted = 0;
  for (const plot of w.plots) if (plot.stage !== Stage.Empty) planted++;
  const full = w.room() === 0,
    // One person cannot look after them all.
    enough = planted >= 8 * w.players.size;
  let best = -1,
    score = Infinity;
  for (let i = beginner ? 0 : turn; i < w.plots.length; i += beginner ? 1 : w.players.size) {
    // What is under the ice only wants water.
    const s = w.plots[i].frozen ? Stage.Dry : w.plots[i].stage;
    if (s === Stage.Growing || (s === Stage.Ripe && full) || (s === Stage.Empty && enough)) continue;
    if (beginner && isTaken(w, p, PLOTS[i].x, PLOTS[i].y, 16)) continue;
    const d = hypot(PLOTS[i].x - x, PLOTS[i].y - y);
    let pr = s === Stage.Restless ? 0 : s === Stage.Ripe ? 60 : s === Stage.Dry ? 90 : 140;
    // Nobody measures: a beginner takes one or another that looks close, or the one that blinks if it is by their side.
    if (beginner) pr = s === Stage.Restless && d < NOTICES ? 0 : 40 + ((w.tick * 31 + p.id * 977 + i * 613) % 97);
    const v = pr + d;
    if (v < score) {
      score = v;
      best = i;
    }
  }
  return best;
}

/**
 * Whether they go to the village: the last one of them, with the beast well fed and enough in the store, and until little is
 * left of it. Nobody counts what will be missing later.
 */
function takesToVillage(w: World, p: Player): boolean {
  if (w.leg !== Leg.Village || [...w.players.values()].findLast((o) => !o.absent && !o.downed) !== p) return false;
  const units = w.stock.reduce((a, b) => a + b),
    isThere = p.mover.x > WAY.from.x + 40;
  const id = nextWork(w.village);
  const needs = CROPS.some((_, crop) => wanted(w.village, id, crop as CropKind) && w.stock[crop] > 0);
  return needs && w.food > (isThere ? 40 : 60) && units > (isThere ? 2 : 5);
}

/** Food at which `medio` leaves the mouth, and who is there giving it. */
const FED = 90;
const feeding = new WeakSet<Player>();

/**
 * Whether the one who feeds the beast goes on doing it. Whoever has walked there gives it a meal and not a single unit: by
 * going back as soon as it was not hungry, alone they spent the day on the way, and looked much worse than they are.
 */
function goesOnFeeding(w: World, p: Player, units: number): boolean {
  const on = feeding.has(p) ? w.food < FED && units > 0 : w.food < BEAST.foodMax - 30 && units > 2;
  feeding[on ? 'add' : 'delete'](p);
  return on;
}

/**
 * Bot de habilidad media: pelea lo cercano, cosecha, alimenta y replanta. Sirve para medir equilibrio. Without talking,
 * each one keeps to some of the plots, the first one feeds the beast and half of them defend the heart.
 */
export function botInput(w: World, p: Player, seq: number, reaction: number, mind: Mind | null = null): PlayerInput {
  const { x, y } = p.mover;
  const input: PlayerInput = { seq, mx: 0, my: 0, ax: 0, ay: 0, buttons: 0, crop: p.crop };
  const go = (tx: number, ty: number, stop = 6): boolean => {
    let d = hypot(tx - x, ty - y);
    if (d <= stop) return true;
    if (w.leg === Leg.Village) {
      ({ x: tx, y: ty } = wayTo(p.mover, { x: tx, y: ty }));
      d = hypot(tx - x, ty - y) || 1;
    }
    input.mx = Math.round(((tx - x) / d) * 127);
    input.my = Math.round(((ty - y) / d) * 127);
    return false;
  };

  const under = dangerAt(w, p.mover, 4);
  if (under && burns(under, sec(0.6))) {
    const out = outOf(under, p.mover);
    go(out.x, out.y, 0);
    return input;
  }
  // Somebody in their first game often sees it too late.
  const aside = (p.id * 7 + Math.floor(w.tick / sec(4))) % (mind ? 3 : 5) === 0 ? null : outOfWay(w, p.mover, 10);
  if (aside) {
    go(aside.x, aside.y, 0);
    return input;
  }
  const boss = w.enemies.find((e) => isEmber(e) || isHunger(e));
  if (boss) {
    const d = hypot(boss.x - x, boss.y - y),
      safe = berth(boss, d) - 6;
    if (d < safe) {
      go(2 * x - boss.x, 2 * y - boss.y, 0);
      if (w.tick % reaction === 0) input.buttons |= Btn.Dash;
      return input;
    }
  }

  let foe = null,
    fd = 150;
  for (const e of w.enemies) {
    // Nobody goes on throwing stones at what they bounce off.
    if (
      e.kind === Nest.Nest ||
      (e.kind === Nest.Brood && !(isLaid(e) && canBreak(w))) ||
      (isDeaf(e) && !(fearsFire(e) && w.stock[Crop.Chili] > 0))
    )
      continue;
    // Most are far away, and this is cheaper than measuring how far.
    if (Math.abs(e.x - x) >= fd || Math.abs(e.y - y) >= fd) continue;
    const d = hypot(e.x - x, e.y - y);
    if (d < fd) {
      fd = d;
      foe = e;
    }
  }
  if (foe) {
    // Error de puntería, para no simular a un jugador perfecto.
    const miss = mind ? 14 : 9;
    input.ax = Math.round(foe.x + Math.sin(w.tick * 0.31 + p.id) * miss);
    input.ay = Math.round(foe.y + Math.cos(w.tick * 0.23 + p.id) * miss);
    input.buttons |= Btn.Fire;
    // With the store full, it shoots at anything: whatever else it harvests would fall to the ground.
    const worth =
      ENEMIES[foe.kind].hp > 25 || isQueen(foe) || isLaid(foe) || isEmber(foe) || isHunger(foe) || w.room() === 0;
    if (worth && w.tick % reaction === 0) {
      // What there is most of, of what reaches that far.
      const only = isShut(foe) || isHidden(foe) ? Crop.Chili : null,
        burnt = reaches(Crop.Chili, foe, fd);
      const near = w.stock.map((n, crop) =>
        (crop === Crop.Chili ? burnt : fd < 130) &&
        (only === null || only === crop) &&
        // The corn bounces off a nest.
        !(crop === Crop.Corn && isLaid(foe))
          ? n
          : 0,
      );
      const most = Math.max(...near);
      if (most > 0) {
        input.crop = near.indexOf(most);
        input.buttons |= Btn.Use;
      }
    }
    const danger =
      isQueen(foe) && ENEMIES[foe.kind].states[foe.state].armour === undefined
        ? foe.state === 'raise'
          ? QUEEN.slam + 12
          : 44
        : foe.kind === EnemyKind.Pumpkin
          ? 62
          : 34;
    if (fd < danger) {
      go(2 * x - foe.x, 2 * y - foe.y, 0);
      if (w.tick % reaction === 0) input.buttons |= Btn.Dash;
      return input;
    }
  }

  // With plenty of everything, it breaks the nest it happens to be next to.
  const units = w.stock.reduce((a, b) => a + b);
  const plenty = w.food > 50 && units >= 6;
  const nest =
    plenty && !foe && !w.night && p.mover.useCd === 0
      ? w.enemies.find((e) => canBeBroken(e) && isWithin(e.x - x, e.y - y, CHILI_CONE.range))
      : undefined;
  if (nest?.burn === 0) {
    input.ax = Math.round(nest.x);
    input.ay = Math.round(nest.y);
    input.crop = w.stock[Crop.Chili] > 0 ? Crop.Chili : Crop.Pumpkin;
    if (w.stock[input.crop] > 0) input.buttons |= Btn.Use;
  }

  let feeder = true;
  if (!mind) for (const id of w.players.keys()) if (id < p.id) feeder = false;
  const feed = (): PlayerInput => {
    const foodStock = CROPS.map((c, i) => c.food * w.stock[i]);
    input.buttons &= ~Btn.Use;
    input.crop = foodStock.indexOf(Math.max(...foodStock));
    // It knows what each one is for, but it does not look at what the coming night will need.
    if (w.beastHp < BEAST.hp / 2 && w.stock[Crop.Pumpkin] > 0) input.crop = Crop.Pumpkin;
    else if (w.food >= 20 && w.haste === 0 && w.stock[Crop.Chili] > 2) input.crop = Crop.Chili;
    if (go(MOUTH.x, MOUTH.y, 20)) input.buttons |= Btn.Interact;
    return input;
  };
  // The bar of the food blinks in red: nothing else matters more.
  if (units > 0 && (mind ? mind.hungry === 2 : feeder && w.food < 20)) return feed();

  // Si muerden el corazón, defenderlo va antes que la granja (la mitad del equipo acude).
  if (mind ? mind.siege : p.id % 2 === 0 && isBitten(w)) {
    go(0, 0, 75);
    return input;
  }

  for (const o of w.players.values())
    if (o.downed && !o.absent && o !== p) {
      go(o.mover.x, o.mover.y, 14);
      return input;
    }

  // The game says what opens that crust. Whoever sees somebody already there goes on with the farm.
  if (boss && isCold(boss) && w.stock[Crop.Chili] > 0) {
    const stand = standFor(Crop.Chili, boss);
    if (!isTaken(w, p, boss.x, boss.y, stand + 10)) {
      go(boss.x, boss.y, stand);
      return input;
    }
  }

  if (mind ? mind.hungry > 0 && units > 0 : feeder && goesOnFeeding(w, p, units)) return feed();

  if (takesToVillage(w, p)) {
    const id = nextWork(w.village),
      { at } = BUILDINGS[id];
    input.buttons &= ~Btn.Use;
    const crop = CROPS.map((_, crop) => (wanted(w.village, id, crop as CropKind) ? w.stock[crop] : 0));
    input.crop = crop.indexOf(Math.max(...crop));
    if (go(at.x, at.y, 12)) input.buttons |= Btn.Interact;
    return input;
  }

  const loose =
    w.room() > 0 ? w.pickups.find((k) => (k.stays && isStop(w)) || isWithin(k.x - x, k.y - y, 80)) : undefined;
  if (loose) {
    go(loose.x, loose.y, 2);
    return input;
  }

  const best = mind ? mind.plot : toDo(w, p, false);
  if (best >= 0) {
    if (w.plots[best].stage === Stage.Empty) input.crop = w.seeds[best % w.seeds.length];
    if (go(PLOTS[best].x, PLOTS[best].y)) input.buttons |= Btn.Interact;
  }
  return input;
}
