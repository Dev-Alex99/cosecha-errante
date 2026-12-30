import { BED_PLOTS, BOON } from '../config.ts';
import { BOONS, Boon, type BoonId } from '../content/index.ts';
import type { Player } from '../entities.ts';
import { computeShell } from '../shell.ts';
import type { World } from '../world.ts';
import { emptyPlot } from './plots.ts';

const ALL = Object.values(Boon);

/** Whether choosing it once more would still change something: the store has an end. */
function helps(boons: readonly BoonId[], id: BoonId): boolean {
  if (boons.includes(id) && !BOONS[id].again) return false;
  const [now, then] = [computeShell(boons), computeShell([...boons, id])];
  return (Object.keys(now) as (keyof typeof now)[]).some((name) => now[name] !== then[name]);
}

/** A night is over. Until the team has a bigger store, that is one of the three: it is what everybody lacks. */
export function offerBoons(w: World): void {
  const left = ALL.filter((id) => helps(w.boons, id));
  const drawn = new Set(left.filter((id) => id === Boon.DeepBarn && !w.boons.includes(id)));
  while (drawn.size < Math.min(BOON.choices, left.length)) {
    const rest = left.filter((id) => !drawn.has(id));
    drawn.add(rest[Math.floor(w.random() * rest.length)]);
  }
  // Always in the same order, so that nothing is said by the place of each one.
  w.choice = left.filter((id) => drawn.has(id));
  for (const p of w.players.values()) p.vote = null;
}

/** Of those who are there: whoever lost the connection neither counts nor keeps the rest waiting. */
const voters = (w: World): Player[] => [...w.players.values()].filter((p) => !p.absent);

/** It closes once everybody has said one, or when the time is over. */
export function stepBoons(w: World): void {
  if (w.choice.length === 0) return;
  const team = voters(w);
  if (w.clock < BOON.open && team.some(({ vote }) => vote === null)) return;
  const votes = w.choice.map((id) => team.filter(({ vote }) => vote === id).length);
  const most = Math.max(...votes);
  // The one with the most votes. Chance decides among those that have as many, also when nobody has said any.
  const tied = w.choice.filter((_, i) => votes[i] === most);
  const chosen = tied.length > 1 ? tied[Math.floor(w.random() * tied.length)] : tied[0];
  w.choice = [];
  for (const p of w.players.values()) p.vote = null;
  gain(w, chosen);
}

function gain(w: World, id: BoonId): void {
  const before = w.shell();
  w.boons = [...w.boons, id];
  const { beds, compost } = w.shell();
  // Here, and not with those of the players: a team that was bigger before already has more than its own.
  for (let i = before.beds * BED_PLOTS; i < beds * BED_PLOTS; i++) w.plots.push(emptyPlot());
  // It is already good for the day in which it is chosen.
  w.compost += compost - before.compost;
}
