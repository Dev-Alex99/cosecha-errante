import { DT, sec } from '../../config.ts';
import type { AwakenedDef } from '../defs.ts';
import { Crop } from '../ids.ts';
import { LOOSE, enter, goLoose, moveTo, preyOf, strikeAround, touching, type Loose } from './moves.ts';

const CHARGE = { from: 95, speed: 250, ticks: 14, warning: 16 } as const;

export const awakenedChili: AwakenedDef<'walk' | 'brace' | 'charge' | Loose> = {
  family: 'awakened',
  name: 'Chile despierto',
  states: { walk: {}, brace: { ticks: CHARGE.warning }, charge: { ticks: CHARGE.ticks }, ...LOOSE },
  hp: 60,
  speed: 58,
  radius: 7,
  damage: 18,
  flies: false,
  crop: Crop.Chili,
  think(w, e) {
    const { radius } = awakenedChili;
    if (e.state === 'charge') {
      e.x += e.dx * CHARGE.speed * DT;
      e.y += e.dy * CHARGE.speed * DT;
      strikeAround(w, e, touching(radius, 3), { radius: radius + 6, damage: 4 });
      if (e.age >= CHARGE.ticks) {
        enter(e, 'walk');
        e.cooldown = sec(1.4);
      }
      return;
    }
    if (e.state === 'brace') {
      if (e.age >= CHARGE.warning) enter(e, 'charge');
      return;
    }
    const prey = preyOf(w, e);
    if (goLoose(w, e, prey) || !prey) return;
    const { x, y, d } = prey;
    if (d < CHARGE.from && e.cooldown === 0) {
      e.dx = (x - e.x) / (d || 1);
      e.dy = (y - e.y) / (d || 1);
      enter(e, 'brace');
    } else moveTo(w, e, x, y);
  },
};
