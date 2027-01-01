import {
  BOSSES,
  Btn,
  Crop,
  GUESTS,
  Guest,
  PLAYER,
  PLOTS,
  Stage,
  canEat,
  choreAt,
  type CropKind,
  type Enemy,
  type Player,
  type PlayerInput,
  type World,
} from '../src/index.ts';
import { hypot } from '../src/hypot.ts';
import { distance, go } from './ground.ts';
import { secondsOfFood } from './larder.ts';
import type { Policy } from './strategies.ts';

// What whoever goes as the goatherd or the glutton does besides what everybody does. That of the singer is in singing.ts.

interface Foe {
  e: Enemy;
  d: number;
}
/** How far from the plant those that it can trample are, and how many of them make it worth it. */
const HERD = { near: 110, pack: 3 };
/** How far behind them whoever leads it waits, so that it goes over them on its way. */
const BEYOND = 34;
/** With less life than this nobody keeps one behind, nor with less food than these seconds of it for the beast. */
const HERDS = { hp: 45, food: 12 };

/** Whom that plant follows: the closest goatherd. */
function leaderOf(w: World, e: Enemy): Player | null {
  let best: Player | null = null,
    far = GUESTS[Guest.Goatherd].stats.leash!;
  for (const p of w.players.values()) {
    const d = distance(e, p.mover);
    if (p.guest !== Guest.Goatherd || p.downed || p.absent || d > far) continue;
    best = p;
    far = d;
  }
  return best;
}
/** Those around that plant that it would be worth to lead it over, or null. */
function flock(w: World, { e }: Foe, herds: Policy['herds'], foes: readonly Foe[]): readonly Foe[] | null {
  const leader = leaderOf(w, e);
  if (!leader || (herds !== 'always' && leader.hp < HERDS.hp)) return null;
  const pack = foes.filter((one) => w.defOf(one.e).family !== 'awakened' && distance(one.e, e) < HERD.near);
  const isBoss = pack.some((one) => BOSSES.some(({ kind }) => kind === one.e.kind));
  return pack.length >= (herds === 'always' ? 1 : HERD.pack) || isBoss ? pack : null;
}
const isAwake = (w: World, { e }: Foe): boolean => w.defOf(e).family === 'awakened';

/** What the goatherd does not shoot: the plants that are working for them. */
export const spared = (w: World, p: Player, { herds }: Policy, foes: readonly Foe[]): readonly Foe[] =>
  p.guest !== Guest.Goatherd || herds === 'never'
    ? foes
    : foes.filter((foe) => !isAwake(w, foe) || !flock(w, foe, herds, foes));

/** Walks to the other side of them, with the plant behind. False if there is nothing to lead, or nowhere. */
export function lead(w: World, p: Player, { herds }: Policy, foes: readonly Foe[], input: PlayerInput): boolean {
  if (p.guest !== Guest.Goatherd || herds === 'never') return false;
  if (herds !== 'always' && secondsOfFood(w) < HERDS.food) return false;
  for (const plant of foes) {
    if (!isAwake(w, plant) || leaderOf(w, plant.e) !== p) continue;
    const pack = flock(w, plant, herds, foes);
    if (!pack) continue;
    const x = pack.reduce((sum, { e }) => sum + e.x, 0) / pack.length,
      y = pack.reduce((sum, { e }) => sum + e.y, 0) / pack.length,
      far = hypot(x - plant.e.x, y - plant.e.y) || 1;
    const to = { x: x + ((x - plant.e.x) / far) * BEYOND, y: y + ((y - plant.e.y) / far) * BEYOND };
    return !go(p.mover, to, 8, input);
  }
  return false;
}

/** Life under which the glutton eats corn, and under which she does even if the beast has little left. */
const SNACK = { hurt: 55, dying: 25 };
/** Seconds of food that must be left for the beast for her to eat of it. */
const SPARE = 25;

/** What she would eat now, with some left for the rest. Null, nothing. */
function snack(w: World, p: Player, { eats }: Policy, foes: readonly Foe[]): CropKind | null {
  const { x, y, run } = p.mover,
    { stock } = w;
  const can = (crop: CropKind): boolean => canEat(w, x, y, crop, { hp: p.hp, run, guarded: p.guarded });
  if (eats === 'always') return w.seeds.find(can) ?? null;
  const close = foes.filter(({ d }) => d < 120).length,
    hasFood = secondsOfFood(w) > SPARE;
  if (can(Crop.Corn) && (p.hp < SNACK.dying || (p.hp < SNACK.hurt && hasFood))) return Crop.Corn;
  if (!hasFood) return null;
  const isFallen = [...w.players.values()].some((o) => o.downed && !o.absent && distance(o.mover, p.mover) > 60);
  if (stock[Crop.Chili] > 3 && can(Crop.Chili) && (isFallen || (close > 2 && p.hp < PLAYER.hp / 2))) return Crop.Chili;
  if (stock[Crop.Pumpkin] > 1 && can(Crop.Pumpkin) && (close > 3 || (close > 0 && p.hp < SNACK.hurt)))
    return Crop.Pumpkin;
  const dry = w.plots.filter((plot, i) => plot.stage === Stage.Dry && distance(PLOTS[i], p.mover) < 70).length;
  return stock[Crop.Onion] > 1 && dry > 1 && can(Crop.Onion) ? Crop.Onion : null;
}

/** With a hand free, and where the key does nothing else. */
export function eat(w: World, p: Player, policy: Policy, foes: readonly Foe[], input: PlayerInput): void {
  if (p.guest !== Guest.Glutton || policy.eats === 'never' || (input.buttons & Btn.Interact) !== 0) return;
  const crop = snack(w, p, policy, foes);
  const { x, y, run } = p.mover;
  if (crop === null) return;
  const eater = { hp: p.hp, run, guarded: p.guarded };
  if (choreAt(w, w.village, x, y, crop, null, eater)?.plot !== -1) return;
  input.crop = crop;
  input.buttons = (input.buttons & ~Btn.Use) | Btn.Interact;
}
