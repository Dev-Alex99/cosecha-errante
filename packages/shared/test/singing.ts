import {
  BED_PLOTS,
  CROPS,
  Guest,
  PLOTS,
  SONG,
  Stage,
  sec,
  type Player,
  type PlayerInput,
  type World,
} from '../src/index.ts';
import { distance, go, nearest, type Point } from './ground.ts';
import type { Policy } from './strategies.ts';

/** The middle of a bed, from where a song reaches all of it. */
const STAGES = Array.from({ length: PLOTS.length / BED_PLOTS }, (_, bed) => ({
  bed,
  ...PLOTS[bed * BED_PLOTS + 1],
}));
/** What walks to the middle of a bed still stops the song: closer than this, it stands. */
const THERE = 12;
/** How long before a plant wakes up its song starts. */
const LAST = sec(3);
/** With an enemy this close, whoever sings when it is needed does something else. */
const CALM = 200;

/** Where the singer would sing now, or null if there is something better to do. */
function stageFor(w: World, p: Player, { sings }: Policy, foes: readonly { d: number }[]): Point | null {
  if (p.guest !== Guest.Singer) return null;
  const plants = (bed: number) => w.plots.slice(bed * BED_PLOTS, (bed + 1) * BED_PLOTS);
  const worth = ({ bed, ...at }: (typeof STAGES)[number]): number => {
    // A whole bed is worth more than the way to it, and the one where they already are is not left for one like it.
    const near = 1 - distance(at, p.mover) / 1000;
    if (sings === 'always') return plants(bed).filter(({ stage }) => stage >= Stage.Growing).length * near;
    // What is about to wake up and does not fit in the store. Until then there is something better to do.
    const wakes = plants(bed).filter(
      ({ stage, crop, t }) =>
        stage === Stage.Restless && t > CROPS[crop].restless - LAST && w.room() < CROPS[crop].yield,
    );
    return wakes.length * near;
  };
  // By day there is time to harvest it, and what does not fit is not missed.
  if (!w.night || (sings === 'need' && foes.some(({ d }) => d < CALM))) return null;
  const best = STAGES.reduce((a, b) => (worth(b) > worth(a) ? b : a));
  // Two songs hold no more than one.
  const first = nearest(w, best, ({ guest }) => guest === Guest.Singer);
  return worth(best) > 0 && (sings === 'always' || first === p) ? best : null;
}
/** Whoever goes as the singer and has not chosen to sing takes a step from time to time: what grows would stop. */
export function keepSilent(
  w: World,
  p: Player,
  policy: Policy,
  foes: readonly { d: number }[],
  input: PlayerInput,
): void {
  if (p.guest !== Guest.Singer || p.still < SONG.after - sec(0.3) || input.buttons !== 0) return;
  if (stageFor(w, p, policy, foes)) return;
  if (input.mx === 0 && input.my === 0) input.mx = p.mover.x > 0 ? -100 : 100;
}

/** Stands there and does nothing else. False if it is not the time to sing. */
export function sing(w: World, p: Player, policy: Policy, foes: readonly { d: number }[], input: PlayerInput): boolean {
  const stage = stageFor(w, p, policy, foes);
  if (!stage) return false;
  input.buttons = 0;
  if (distance(p.mover, stage) < SONG.radius / 2 && p.still > 0) return true;
  go(p.mover, stage, THERE, input);
  return true;
}
