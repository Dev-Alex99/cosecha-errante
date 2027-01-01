import type { Enemy } from '../../entities.ts';
import type { World } from '../../world.ts';
import type { Mind } from '../defs.ts';
import { BURROW, awakenedTurnip } from '../enemies/awakened-turnip.ts';
import type { Awakened } from '../ids.ts';
import type { StateOf } from '../index.ts';
import { enter, goLoose, moveTo, preyOf, strikeAround } from './moves.ts';

type State = StateOf<typeof Awakened.Turnip>;

/** What comes once each of these has lasted what it lasts. */
const NEXT: Partial<Record<State, State>> = { dig: 'under', rise: 'snap', snap: 'dizzy', dizzy: 'walk' };

/** It follows its prey until it is beneath it, or runs out of breath. */
function swim(w: World, e: Enemy<State>): void {
  const prey = preyOf(w, e);
  if (!prey || prey.d < BURROW.under || e.age >= BURROW.lasts) enter(e, 'rise');
  else moveTo(w, e, prey.x, prey.y, BURROW.speed);
}

export const awakenedTurnipMind: Mind<State> = {
  think(w, e) {
    if (e.state === 'under') return swim(w, e);
    const next = NEXT[e.state];
    if (next) {
      if (e.age < awakenedTurnip.states[e.state].ticks!) return;
      enter(e, next);
      if (next === 'snap') strikeAround(w, e, BURROW.radius, { radius: BURROW.radius, damage: BURROW.tramples });
      if (next === 'walk') e.cooldown = BURROW.rests;
      return;
    }
    const prey = preyOf(w, e);
    if (goLoose(w, e, prey) || !prey) return;
    if (prey.d < BURROW.from && e.cooldown === 0) enter(e, 'dig');
    else moveTo(w, e, prey.x, prey.y);
  },
};
