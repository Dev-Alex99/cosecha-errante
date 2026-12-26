import { DT, ENEMIES, PLOTS, Phase, type EnemyView, type Snapshot } from '@ce/shared';
import { BEAST_SOUNDS, JOURNEY_SOUNDS } from '../entities/beast.ts';
import { growthOf } from '../entities/card.ts';
import { CROP_CARDS, ENEMY_CARDS, SHOT_CARDS } from '../entities/index.ts';
import { PLAYER_CARDS, bearingOf } from '../entities/player.ts';
import { lerp, stateAt, type Moment } from '../render/moment.ts';
import { play, setScene, silence } from './audio.ts';

/** What each one of a kind was doing in the last frame. */
class Known {
  private readonly all = new Map<number, { id: number; doing: string; frame: number }>();
  private frame = 0;

  /** Whether it has just started doing it. */
  starts(id: number, doing: string): boolean {
    const one = this.all.get(id);
    if (!one) {
      this.all.set(id, { id, doing, frame: this.frame });
      return true;
    }
    one.frame = this.frame;
    if (one.doing === doing) return false;
    one.doing = doing;
    return true;
  }

  /** Forgets whoever was not there in this frame. */
  sweep(gone?: (id: number) => void): void {
    for (const { id, frame } of this.all.values())
      if (frame !== this.frame) {
        this.all.delete(id);
        gone?.(id);
      }
    this.frame++;
  }
}

/** What marks time while something goes on, in seconds of the game. */
class Pace {
  private left = 0;
  private readonly every: number;

  constructor(every: number) {
    this.every = every;
  }
  /** Whether it is time again. The first one comes at once. */
  passes(seconds: number): boolean {
    this.left -= seconds;
    if (this.left > 0) return false;
    this.left = Math.max(0, this.left + this.every);
    return true;
  }
  stop(): void {
    this.left = 0;
  }
}

/** A foot of the farmer, and one of the beast at its usual pace. */
const STRIDE = 0.21,
  BEAST_STRIDE = 1.85;
/** Ticks that a warning can be late without anybody noticing. More than that, it starts further on. */
const LATE = 2;

const PHASES = Object.fromEntries(
  Object.entries(Phase).map(([name, phase]) => [phase, name as keyof typeof Phase]),
) as Readonly<Record<number, keyof typeof Phase>>;

/** Whether the blow it warns of is for that player: the enemies go for the nearest one who is standing. */
function threatens(e: EnemyView, state: string, { players }: Snapshot, me: number): boolean {
  let nearest = -1,
    distance = ENEMY_CARDS[e.kind].threatens[state] ?? 0;
  for (const p of players) {
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    if (p.downed || p.absent || d >= distance) continue;
    nearest = p.id;
    distance = d;
  }
  return nearest === me;
}

/**
 * Plays the sound of what each one starts to do, at the moment it is drawn. It sees the same as the screen, so nobody who
 * draws has to know about sound.
 */
export class StateSounds {
  private readonly players = new Known();
  private readonly enemies = new Known();
  private readonly plots = new Known();
  private readonly shots = new Known();
  private readonly beast = new Known();
  private readonly journey = new Known();
  private readonly strides = new Map<number, Pace>();
  private readonly beastStride = new Pace(BEAST_STRIDE);
  private readonly doing = { state: '', age: 0 };
  private drawn = Infinity;

  update(moment: Moment, me: number): void {
    const { a, b, t } = moment;
    const tick = lerp(a.tick, b.tick, t);
    const seconds = Math.max(0, tick - this.drawn) * DT;
    this.drawn = tick;

    this.updateBeast(b, seconds);
    for (const p of b.players) {
      const bearing = bearingOf(p),
        cue = PLAYER_CARDS[p.id].sounds[bearing],
        starts = this.players.starts(p.id, bearing);
      let stride = this.strides.get(p.id);
      if (!stride) this.strides.set(p.id, (stride = new Pace(STRIDE)));
      if (bearing === 'walk') {
        if (stride.passes(seconds)) play(cue, p);
        continue;
      }
      stride.stop();
      if (starts) play(cue, p);
    }
    for (const e of b.enemies.values()) {
      const { state, age } = stateAt(moment, e, this.doing);
      if (!this.enemies.starts(e.id, state)) continue;
      const timed = ENEMIES[e.kind].states[state].ticks !== undefined;
      play(ENEMY_CARDS[e.kind].sounds[state], {
        x: e.x,
        y: e.y,
        maker: e.id,
        aimed: threatens(e, state, b, me),
        // The end of a warning is the blow, so it must end on time.
        late: timed && age > LATE ? age * DT : 0,
      });
    }
    for (let i = 0; i < b.plots.length; i++) {
      const growth = growthOf(b.plots[i]);
      if (growth !== null && this.plots.starts(i, growth)) play(CROP_CARDS[b.plots[i].crop].sounds[growth], PLOTS[i]);
    }
    for (const s of b.shots.values()) if (this.shots.starts(s.id, 'flying')) play(SHOT_CARDS[s.kind].sound, s);
    this.players.sweep();
    this.enemies.sweep(silence);
    this.plots.sweep();
    this.shots.sweep();
  }

  private updateBeast({ phase, night, food, walk }: Snapshot, seconds: number): void {
    setScene(phase === Phase.Won ? 'won' : phase === Phase.Lost ? 'lost' : night ? 'night' : 'day');
    if (this.journey.starts(0, String(phase))) play(JOURNEY_SOUNDS[PHASES[phase]]);
    const hungry = phase === Phase.Playing && food <= 0;
    if (this.beast.starts(0, String(hungry)) && hungry) play(BEAST_SOUNDS.hungry);
    if (walk > 0 && this.beastStride.passes(seconds * walk)) play(BEAST_SOUNDS.step);
  }
}
