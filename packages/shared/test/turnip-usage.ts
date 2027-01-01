import { DECOY, DT, ENEMIES, Ev, Shot, type World } from '../src/index.ts';

/** What the turnip changes: whom its decoys take away, and what bites a heart with thorns. */
export interface TurnipUsage {
  /** Decoys, the seconds that they stood and, in them, the parasites that were within their reach on average. */
  decoys: number;
  stood: number;
  called: number;
  /** Bites to the heart while it had thorns. */
  pricked: number;
  /** Seconds with them. */
  bristled: number;
}

export function watchTurnip(w: World): { usage: TurnipUsage; look: (seen: number) => void } {
  const usage: TurnipUsage = { decoys: 0, stood: 0, called: 0, pricked: 0, bristled: 0 };
  let last = -1,
    near = 0;
  return {
    usage,
    look: (seen) => {
      for (const s of w.projectiles) {
        if (s.kind !== Shot.Decoy) continue;
        if (s.id > last) {
          last = s.id;
          usage.decoys++;
        }
        usage.stood += DT;
        for (const e of w.enemies)
          if (ENEMIES[e.kind].family === 'parasite' && Math.hypot(e.x - s.x, e.y - s.y) < DECOY.reach) near += DT;
      }
      usage.called = usage.stood > 0 ? near / usage.stood : 0;
      if (w.bristling === 0) return;
      usage.bristled += DT;
      for (let i = seen; i < w.events.length; i++) if (w.events[i].type === Ev.HeartHurt) usage.pricked++;
    },
  };
}
