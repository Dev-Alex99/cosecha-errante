import {
  BEAST,
  Btn,
  CROPS,
  MOUTH,
  Phase,
  type CropKind,
  type Farm,
  type Mover,
  type PlayerInput,
  type PlayerStats,
  type PlayerView,
  type ShellStats,
  type Snapshot,
} from '@ce/shared';
import { nestText, plotText } from './alerts.ts';
import { keyName } from './input.ts';
import { mealText } from './meal.ts';

const E = keyName('interact');

/** What this player has within reach, with what they have in the hand. */
interface Reach {
  s: Snapshot;
  /** With what they have done and the server does not know yet. */
  farm: Farm;
  me: PlayerView | undefined;
  /** -1 if there is none. */
  plot: number;
  atMouth: boolean;
  crop: CropKind;
  stats: PlayerStats;
  shell: Pick<ShellStats, 'barn'>;
}

/** What the interact key does there, or what is happening to them. */
export function hintText({ s, farm, me, plot, atMouth, crop, stats, shell }: Reach): string {
  if (s.phase !== Phase.Playing || !me) return '';
  if (me.downed)
    return s.players.some((p) => p.id !== me.id && !p.absent)
      ? 'Caíste: que un compañero se acerque'
      : 'Caíste: te levantarás en unos segundos';
  const name = CROPS[crop].name.toLowerCase();
  if (atMouth) {
    if (farm.stock[crop] === 0) return `No queda ${name}`;
    return farm.food >= 99 ? 'La bestia está llena' : `${E} · ${mealText(crop, farm.food, s, stats)}`;
  }
  if (plot < 0) return nestText(s, farm.stock, me, crop);
  return plotText(farm.plots[plot], farm.stock, name, stats, shell.barn);
}

/** Whether a key that has just been pressed can do nothing there. Resting from the last time is not that. */
export function isDenied({ buttons, crop }: PlayerInput, held: number, { x, y }: Mover, farm: Farm): boolean {
  const pressed = buttons & ~held,
    empty = farm.stock[crop] === 0;
  if (pressed & Btn.Use && empty) return true;
  const atMouth = Math.hypot(x - MOUTH.x, y - MOUTH.y) < MOUTH.r;
  return (pressed & Btn.Interact) !== 0 && atMouth && (empty || farm.food >= BEAST.foodMax - 1);
}
