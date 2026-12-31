import { BED_PLOTS, HEART_RADIUS, NIGHT_TICKS, PLOTS, Stage, sec } from '../../config.ts';
import { Ev, NO_OWNER, type Enemy } from '../../entities.ts';
import { hypot } from '../../hypot.ts';
import type { World } from '../../world.ts';
import type { BossMind } from '../defs.ts';
import { DIVE, EAT, GAPE, PAUSES, QUEEN, RAISE, nestQueen } from '../enemies/nest-queen.ts';
import type { Boss } from '../ids.ts';
import type { StateOf } from '../index.ts';
import { biteHeart, enter, moveTo, strikeAround } from './moves.ts';

type State = StateOf<typeof Boss.NestQueen>;

const canEat = ({ stage }: { stage: number }): boolean => stage === Stage.Ripe || stage === Stage.Restless;

/** The next one she goes for, or -1: the closest of the bed that has the most, unless another is much nearer. */
export function tastiest({ plots }: Pick<World, 'plots'>, { x, y }: { x: number; y: number }): number {
  let best = -1,
    most = -Infinity;
  for (let bed = 0; bed < plots.length; bed += BED_PLOTS) {
    let count = 0,
      first = -1,
      near = Infinity;
    for (let i = bed; i < bed + BED_PLOTS; i++) {
      if (!canEat(plots[i])) continue;
      count++;
      const d = hypot(PLOTS[i].x - x, PLOTS[i].y - y);
      if (d < near) [near, first] = [d, i];
    }
    const worth = count * QUEEN.lure - near;
    if (worth > most) [most, best] = [worth, first];
  }
  return best;
}

/** Whether somebody she would strike is near. Once the night is over, people no longer stop her, but plants do. */
const isCrowded = (w: World, e: Enemy): boolean =>
  (!isDone(w) && w.nearestPlayer(e.x, e.y).d < QUEEN.near) ||
  w.enemies.some((o) => w.defOf(o).family === 'awakened' && hypot(o.x - e.x, o.y - e.y) < QUEEN.near);

/** For good after the length of any other night, so that nobody can make the last one longer by feeding her and the beast. */
const isDone = ({ clock }: World): boolean => clock >= NIGHT_TICKS;

/** Times what her blows do: more and more once the night should be over, so that nobody can hold her for ever. */
const rage = ({ overtime }: World): number => 1 + overtime / QUEEN.rages;

export const nestQueenMind: BossMind<State> = {
  struck(e, damage) {
    if (e.state === 'eat' && damage > QUEEN.grip) enter(e, 'reel');
    hide(e);
  },
  think(w, e) {
    // Fire takes life without a blow.
    if (e.state !== 'dive' && e.state !== 'climb') hide(e);
    if (e.state === 'dive') {
      // Where she comes back is known as soon as she hides.
      if (e.dx === 0 && e.dy === 0) {
        const { x, y } = w.edge();
        Object.assign(e, { dx: x, dy: y });
        w.emit(Ev.Assault, x, y, e.kind);
      }
      if (e.age < DIVE) return;
      enter(e, 'climb');
      Object.assign(e, { x: e.dx, y: e.dy, dx: 0, dy: 0 });
    }
    const pause = PAUSES[e.state];
    if (pause !== undefined) {
      if (e.age < pause) return;
      enter(e, 'walk');
    }
    if (e.state === 'raise') {
      if (e.age < RAISE) return;
      enter(e, 'slam');
      e.cooldown = sec(2.5);
      w.emit(Ev.Slam, e.x, e.y, 1);
      strikeAround(w, e, QUEEN.slam);
      for (const o of w.targets())
        if (w.defOf(o).family === 'awakened' && hypot(o.x - e.x, o.y - e.y) < QUEEN.slam + w.defOf(o).radius)
          w.hurtEnemy(o, QUEEN.crushes * rage(w), o.x - e.x, o.y - e.y, 160, NO_OWNER);
      return;
    }
    if (e.state === 'gape') {
      if (e.age < GAPE) return;
      enter(e, 'bite');
      e.cooldown = QUEEN.chews;
      biteHeart(w, QUEEN.bite * rage(w));
      return;
    }
    const plot = isDone(w) ? -1 : tastiest(w, e);
    if (e.state === 'eat') return eat(w, e);
    if (e.cooldown === 0 && isCrowded(w, e)) return enter(e, 'raise');
    if (plot < 0) {
      if (hypot(e.x, e.y) > HEART_RADIUS + nestQueen.radius + 3) moveTo(w, e, 0, 0);
      else if (e.cooldown === 0) enter(e, 'gape');
      return;
    }
    const { x, y } = PLOTS[plot];
    if (!isAt(e, plot)) moveTo(w, e, x, y - QUEEN.behind);
    else enter(e, 'eat');
  },
};

/** Whether she has that plot under her jaws. */
const isAt = ({ x, y }: Enemy, plot: number): boolean =>
  hypot(PLOTS[plot].x - x, PLOTS[plot].y - QUEEN.behind - y) <= QUEEN.reach;

/** `brood` counts the times she has. */
function hide(e: Enemy<State>): void {
  const left = QUEEN.hides[e.brood] * e.maxHp;
  if (!(e.hp <= left)) return;
  Object.assign(e, { hp: left, burn: 0, brood: e.brood + 1 });
  enter(e, 'dive');
}

function eat(w: World, e: Enemy<State>): void {
  const at = w.plots.findIndex((plot, i) => canEat(plot) && isAt(e, i));
  // Somebody took it from her mouth, or it woke up in it.
  if (at < 0 || isDone(w)) return enter(e, 'reel');
  if (e.age < EAT) return;
  const plot = w.plots[at];
  Object.assign(plot, { stage: Stage.Empty, t: 0 });
  w.emit(Ev.Eaten, PLOTS[at].x, PLOTS[at].y, plot.crop);
  e.hp = Math.min(e.maxHp, e.hp + QUEEN.heals * e.maxHp);
  enter(e, 'swallow');
}
