import {
  BEAST,
  Btn,
  CROPS,
  Phase,
  RUINS,
  canEat,
  canThrow,
  choreAt,
  doorAt,
  isAtMouth,
  unitsAt,
  type BuildingId,
  type CropKind,
  type Farm,
  type Mover,
  type PlayerInput,
  type PlayerStats,
  type PlayerView,
  type Seeds,
  type ShellStats,
  type Snapshot,
  type Village,
} from '@ce/shared';
import { isNestTip, nestText, plotText } from './alerts.ts';
import { doorText } from './doors.ts';
import { CROP_CARDS } from './entities/index.ts';
import { withName } from './input.ts';
import { mealText } from './meal.ts';

/** What this player has within reach, with what they have in the hand. */
interface Reach {
  s: Snapshot;
  /** With what they have done and the server does not know yet. */
  farm: Farm;
  me: PlayerView | undefined;
  /** -1 if there is none. */
  plot: number;
  /** From where the beast can be fed: `afar`, only by who throws it. */
  mouth: 'near' | 'afar' | null;
  /** The beast wants no more. */
  full: boolean;
  /** Of the village. Null if there is none. */
  door: BuildingId | null;
  village: Village;
  crop: CropKind;
  /** Those that the beast carries. */
  seeds: Seeds;
  stats: PlayerStats;
  shell: Pick<ShellStats, 'barn'>;
}

/** `plot`: the one within reach, or -1. What can be done from afar gives way to anything that is closer. */
export function mouthAt(
  farm: Farm,
  x: number,
  y: number,
  plot: number,
  crop: CropKind,
  stats: PlayerStats,
): Reach['mouth'] {
  if (isAtMouth(x, y)) return 'near';
  return plot < 0 && canThrow(farm, x, y, crop, stats) ? 'afar' : null;
}

/** What the interact key does there, or what is happening to them. */
export function hintText({ s, farm, me, plot, mouth, full, door, village, crop, seeds, stats, shell }: Reach): string {
  if (s.phase !== Phase.Playing || !me) return '';
  if (me.downed)
    return s.players.some((p) => p.id !== me.id && !p.absent)
      ? 'Caíste: que un compañero se acerque'
      : 'Caíste: te levantarás en unos segundos';
  if (door !== null) return doorText(village, door, crop, farm.stock);
  const name = CROPS[crop].name.toLowerCase(),
    nest = mouth === 'near' || plot >= 0 ? '' : nestText(s, farm.stock, me, crop, seeds);
  // It is right there, and the beast, far.
  if (nest !== '') return nest;
  if (mouth) {
    if (farm.stock[crop] === 0) return `No queda ${name}`;
    return full
      ? 'La bestia está llena'
      : withName('interact', mealText(crop, farm.food, s, stats, mouth === 'afar' ? 'Lanzar' : 'Dar'));
  }
  if (plot < 0)
    return stats.appetite > 0 && canEat(farm, me.x, me.y, crop, me)
      ? withName('interact', CROP_CARDS[crop].eaten.says)
      : '';
  return plotText(farm.plots[plot], farm.stock, name, stats, shell.barn, unitsAt(farm, plot, stats));
}

/** What of it is seen under `word`, in the largest letters: with them there is already enough to read. */
export const hintUnder = (word: string, hint: string): string => (word && isNestTip(hint) ? '' : hint);

/** Whether a key that has just been pressed can do nothing there. Resting from the last time is not that. */
export function isDenied(
  { buttons, crop }: PlayerInput,
  held: number,
  { x, y }: Mover,
  farm: Farm,
  village = RUINS,
): boolean {
  const pressed = buttons & ~held,
    empty = farm.stock[crop] === 0;
  if (pressed & Btn.Use && empty) return true;
  const atMouth = isAtMouth(x, y);
  if (pressed & Btn.Interact && doorAt(farm, x, y) !== null)
    return choreAt(farm, village, x, y, crop as CropKind) === null;
  return (pressed & Btn.Interact) !== 0 && atMouth && (empty || farm.food >= BEAST.foodMax - 1);
}
