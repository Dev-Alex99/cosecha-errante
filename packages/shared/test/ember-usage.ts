import { DT, Ev, Shot, type Enemy, type World } from '../src/index.ts';
import { isEmber } from './ember.ts';

/** The fight with the Rescoldo. */
export interface EmberFight {
  /** Seconds from when it comes until it falls. Null if it does not. */
  seconds: number | null;
  /** Of them, those that its crust lasted. */
  crust: number;
  /** Times that a flame got its crust red hot, and plates torn off by a pumpkin then. */
  heated: number;
  plates: number;
  /** Plants that the lava woke up. */
  scalded: number;
  /** Of all its life, from 0 to 1: what the awakened plants took from it. */
  plants: number;
}

/** What is to be called after each tick. `usage` keeps the fight, once there is one. */
export function watchEmber(w: World, usage: { ember: EmberFight | null }): () => void {
  let last: Pick<Enemy, 'state' | 'brood'> | null = null,
    ticks = 0;
  return () => {
    const now = w.enemies.find(isEmber);
    if (now) {
      const fight = (usage.ember ??= { seconds: null, crust: 0, heated: 0, plates: 0, scalded: 0, plants: 0 });
      ticks++;
      if (now.brood < 3) fight.crust += DT;
      if (now.state === 'glow' && last?.state !== 'glow') fight.heated++;
      if (last?.state === 'glow' && now.brood > last.brood) fight.plates++;
      if (w.projectiles.some(({ kind }) => kind === Shot.Lava))
        for (const { type, x, y } of w.events) if (type === Ev.Awaken && isScalded(w, x, y)) fight.scalded++;
    } else if (last && usage.ember) usage.ember.seconds = ticks * DT;
    last = now ? { state: now.state, brood: now.brood } : null;
  };
}
/** Next to lava that has just come up. */
const isScalded = (w: World, x: number, y: number): boolean =>
  w.projectiles.some((s) => s.kind === Shot.Lava && Math.abs(s.x - x) < 50 && Math.abs(s.y - y) < 25);
