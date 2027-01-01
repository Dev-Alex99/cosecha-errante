import { ENEMIES, computeStats, type RunState } from '@ce/shared';
import { PLAYER_COLORS } from '../art/drawings.ts';
import { herderOf } from '../entities/herder.ts';
import type { Leads } from '../entities/victim.ts';
import { play } from '../sound/audio.ts';
import { MIN_VIEW } from './framing.ts';
import { rnd } from './fx.ts';
import type { Scene } from './layers.ts';
import { lerp, type FrameData } from './moment.ts';

// What has woken up and follows the goatherd: the bell sounds once for each one, and what it follows goes through the air
// in the colour of whoever it is after. Without it, nobody would know why it leaves somebody closer alone.

/** Seconds from one mote to the next, and how far from the plant they start. */
const MOTE = 0.09,
  AHEAD = 16;
/** Of each plant that starts to follow somebody. */
export const BELL = 'bell';
/** How far from them everybody sees, whatever their window. */
const SEES = { x: MIN_VIEW.width / 2, y: MIN_VIEW.height / 2 } as const;
const COLORS = PLAYER_COLORS.map((color) => Number.parseInt(color.slice(1), 16));

/** It comes in its own part of the code. */
export class Herd {
  private readonly scene: Scene;
  private readonly following = new Set<number>();
  private last = 0;
  private wait = 0;

  private readonly players: () => RunState['players'];
  private known: RunState['players'] | null = null;
  /** By seat. */
  private leashes: readonly number[] = [];

  constructor(scene: Scene, players: () => RunState['players']) {
    this.scene = scene;
    this.players = players;
  }

  /** Also for whoever shows or sounds a warning. The list of the players is another one each time that something of it changes. */
  readonly leads: Leads = (e, now) => {
    const players = this.players();
    if (players !== this.known) {
      const leashes: number[] = [];
      for (const { id, guest } of players) leashes[id] = computeStats([], guest).leash;
      this.leashes = leashes;
      this.known = players;
    }
    return herderOf(e, now, this.leashes);
  };

  draw(f: FrameData): void {
    const { a, b, t, me } = f,
      { time, fx } = this.scene;
    this.wait -= time - this.last;
    this.last = time;
    const sends = this.wait <= 0;
    if (sends) this.wait = MOTE;
    for (const id of this.following) if (!b.enemies.has(id)) this.following.delete(id);
    for (const e of b.enemies.values()) {
      const herder = this.leads(e, b);
      if (!herder) {
        this.following.delete(e.id);
        continue;
      }
      const from = a.enemies.get(e.id) ?? e,
        x = lerp(from.x, e.x, t),
        y = lerp(from.y, e.y, t) - ENEMIES[e.kind].radius;
      // For one that the goatherd does not see yet it sounds later, when it comes into their view.
      if (!this.following.has(e.id) && Math.abs(herder.x - x) < SEES.x && Math.abs(herder.y - y) < SEES.y) {
        this.following.add(e.id);
        fx.puff(x, y, COLORS[herder.id], 8, 40);
        play(BELL, { x: herder.x, y: herder.y });
      }
      if (!sends) continue;
      const dx = (herder.id === me ? f.x : herder.x) - x,
        dy = (herder.id === me ? f.y : herder.y) - y,
        far = Math.hypot(dx, dy) || 1;
      if (far < AHEAD * 2) continue;
      const along = AHEAD / far,
        speed = rnd(70, 110);
      fx.add('px', x + dx * along + rnd(-3, 3), y + dy * along + rnd(-3, 3), {
        vx: (dx / far) * speed,
        vy: (dy / far) * speed,
        tint: COLORS[herder.id],
        life: Math.min(0.7, (far - AHEAD) / speed),
        from: 1,
        to: 0.3,
      });
    }
  }
}
