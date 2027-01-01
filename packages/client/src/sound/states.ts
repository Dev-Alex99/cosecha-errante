import { DT, ENEMIES, PLOTS, Phase, type EnemyView, type PlotView, type Snapshot } from '@ce/shared';
import { bossOf } from '../alerts.ts';
import { BEAST_SOUNDS, JOURNEY_SOUNDS, NEW_LAND, STEP } from '../entities/beast.ts';
import { growthOf, soundOf } from '../entities/card.ts';
import { CROP_CARDS, ENEMY_CARDS, SHOT_CARDS } from '../entities/index.ts';
import { CRADLE } from '../entities/upgrades/patience.ts';
import { BRAMBLE } from '../entities/bramble.ts';
import { SUN_COMES } from '../entities/pass.ts';
import { victimOf } from '../entities/victim.ts';
import { PLAYER_CARDS, bearingOf } from '../entities/player.ts';
import { BEAT_SOUNDS, BREATH, actOf, beatsGone, mostUrgent, ticksLeft, wakerOf } from '../entities/waking.ts';
import {
  arrived,
  bodyAt,
  createBody,
  helpedBy,
  lerp,
  moodOf,
  present,
  stateAt,
  Swallowed,
  type FrameData,
  type Moment,
} from '../render/moment.ts';
import { Way } from '../render/way.ts';
import { play, setScene, silence } from './audio.ts';
import type { Scene } from './sounds.ts';

/** What each one of a kind was doing in the last frame. */
class Known {
  private readonly all = new Map<number, { id: number; doing: string; frame: number }>();
  private frame = 0;
  /** How many of them are there in this frame. */
  private count = 0;

  /** Whether it has just started doing it. */
  starts(id: number, doing: string): boolean {
    const one = this.all.get(id);
    if (!one) {
      this.all.set(id, { id, doing, frame: this.frame });
      this.count++;
      return true;
    }
    if (one.frame !== this.frame) this.count++;
    one.frame = this.frame;
    if (one.doing === doing) return false;
    one.doing = doing;
    return true;
  }

  /** Forgets whoever was not there in this frame. */
  sweep(gone?: (id: number) => void): void {
    if (this.count < this.all.size)
      for (const { id, frame } of this.all.values())
        if (frame !== this.frame) {
          this.all.delete(id);
          gone?.(id);
        }
    this.count = 0;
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

/** A foot of the farmer, and the crackling of whoever burns. */
const STRIDE = 0.21,
  CRACKLE = 0.35;
/** Ticks that a warning can be late without anybody noticing. More than that, it starts further on. */
const LATE = 2;

const PHASES = Object.fromEntries(
  Object.entries(Phase).map(([name, phase]) => [phase, name as keyof typeof Phase]),
) as Readonly<Record<number, keyof typeof Phase>>;

/**
 * Plays the sound of what each one starts to do, at the moment it is drawn. It sees the same as the screen, so nobody who
 * draws has to know about sound.
 */
export class StateSounds {
  private readonly players = new Known();
  private readonly enemies = new Known();
  private readonly plots = new Known();
  private readonly cradles = new Known();
  private readonly brambles = new Known();
  /** The plant that wakes up first, or -1, and how many of its beats have gone by. */
  private waking = -1;
  private beats = 0;
  private readonly shots = new Known();
  private readonly beast = new Known();
  private readonly journey = new Known();
  private readonly strides = new Map<number, Pace>();
  private readonly fires = new Map<number, Pace>();
  private readonly body = createBody();
  private readonly hurry = new Swallowed();
  private readonly way = new Way();
  private steps = Infinity;
  /** Whether what grows is known. What was already there when this player came in does not start now. */
  private rooted = false;
  private resumed = false;
  private readonly gone = (id: number): void => {
    silence(id);
    this.fires.delete(id);
  };
  private readonly doing = { state: '', age: 0 };
  private drawn = Infinity;
  /** Seconds since the last night was over. */
  private won = 0;

  /** What comes next has nothing to do with what was seen before. */
  forget(): void {
    this.rooted = false;
  }

  /** The game was stopped and goes on: whatever was cut halfway and has an end goes on too, from where it is by now. */
  resume(): void {
    this.resumed = true;
  }

  update(moment: Moment & Partial<FrameData>, me: number): void {
    const { a, b, t } = moment;
    const tick = lerp(a.tick, b.tick, t);
    const seconds = Math.max(0, tick - this.drawn) * DT;
    this.drawn = tick;
    const now = arrived(moment) ? b : a;

    this.updateBeast(moment, now, seconds);
    this.updatePlayers(moment, me, seconds);
    this.updateEnemies(moment, now, me, seconds);
    this.updatePlots(moment.plots ?? now.plots, now.phase === Phase.Playing);
    this.resumed = false;
    for (const s of b.shots.values())
      if (present(moment, a.shots.get(s.id)) && this.shots.starts(s.id, 'flying')) play(SHOT_CARDS[s.kind].sound, s);
    this.shots.sweep();
  }

  private updatePlayers(f: Moment & Partial<FrameData>, me: number, seconds: number): void {
    for (const p of f.b.players) {
      const x = p.id === me ? (f.x ?? p.x) : p.x,
        y = p.id === me ? (f.y ?? p.y) : p.y;
      const body = bodyAt(f, p, this.body);
      const bearing = bearingOf(body, helpedBy(f, p, x, y) !== undefined, f.b.phase),
        cue = PLAYER_CARDS[p.id].sounds[bearing],
        starts = this.players.starts(p.id, bearing);
      let stride = this.strides.get(p.id);
      if (!stride) this.strides.set(p.id, (stride = new Pace(STRIDE)));
      if (bearing === 'walk') {
        if (stride.passes(seconds)) play(cue, { x, y });
        continue;
      }
      stride.stop();
      if (starts) play(cue, { x, y });
    }
    this.players.sweep();
  }

  private updateEnemies(moment: Moment & Partial<FrameData>, now: Snapshot, me: number, seconds: number): void {
    const { b } = moment;
    for (const e of b.enemies.values()) {
      if (!present(moment, moment.a.enemies.get(e.id))) continue;
      this.crackle(e, now.enemies.get(e.id)?.burning ?? false, seconds);
      const { state, age } = stateAt(moment, e, this.doing);
      const { states, family } = ENEMIES[e.kind];
      const timed = states[state].ticks !== undefined,
        starts = this.enemies.starts(e.id, state);
      if (!starts && !(this.resumed && timed)) continue;
      // What a boss does is long, and a blow can cut it short.
      if (starts && family === 'boss') silence(e.id);
      play(ENEMY_CARDS[e.kind].sounds[state], {
        x: e.x,
        y: e.y,
        maker: e.id,
        aimed: victimOf(e, state, b, moment.leads)?.id === me,
        // Against the heart: nobody else is going to deal with it.
        shared: ENEMY_CARDS[e.kind].alarms?.[state],
        // The end of a warning is the blow, so it must end on time.
        late: timed && age > LATE ? age * DT : 0,
      });
    }
    this.enemies.sweep(this.gone);
  }

  private crackle(e: EnemyView, burning: boolean, seconds: number): void {
    let fire = this.fires.get(e.id);
    if (!burning) {
      fire?.stop();
      return;
    }
    if (!fire) this.fires.set(e.id, (fire = new Pace(CRACKLE)));
    if (fire.passes(seconds)) play(ENEMY_CARDS[e.kind].burning.sound, { x: e.x, y: e.y, maker: e.id });
  }

  private updatePlots(plots: readonly PlotView[], playing: boolean): void {
    for (let i = 0; i < plots.length; i++) {
      const growth = growthOf(plots[i]);
      if (plots[i].patient && this.cradles.starts(i, 'woven') && this.rooted) play(CRADLE.sound, PLOTS[i]);
      if (plots[i].wild && this.brambles.starts(i, 'grown') && this.rooted) play(BRAMBLE.sound, PLOTS[i]);
      if (growth === null || !this.plots.starts(i, growth) || !this.rooted) continue;
      play(CROP_CARDS[plots[i].crop].sounds[growth], PLOTS[i]);
    }
    this.plots.sweep();
    this.cradles.sweep();
    this.brambles.sweep();
    this.updateWaking(playing ? plots : []);
    this.rooted = true;
  }

  /** The ground beats with the plant that wakes up first. With all of them nobody would know how long is left. */
  private updateWaking(plots: readonly PlotView[]): void {
    const first = mostUrgent(plots, this.waking);
    if (first !== this.waking) {
      if (this.waking >= 0) silence(wakerOf(this.waking));
      this.waking = first;
      this.beats = 0;
    }
    if (first < 0) return;
    const left = ticksLeft(plots[first]),
      act = actOf(left),
      // The breath is one more beat, the last one.
      beats = beatsGone(left) + (act === 'gathers' ? 1 : 0);
    const { x, y } = PLOTS[first],
      maker = wakerOf(first);
    // The first one that is seen of a plant comes with its call, or in the middle of its time.
    if (this.beats > 0 && beats > this.beats) play(BEAT_SOUNDS[act], { x, y, maker });
    // It was cut when the game stopped, and it must end when the plant wakes up.
    else if (this.resumed && act === 'gathers') play(BEAT_SOUNDS[act], { x, y, maker, late: (BREATH - left) * DT });
    this.beats = beats;
  }

  /** The night changes with a boss, and also while it is under the shell. */
  private nightOf(moment: Moment): Scene {
    if (!bossOf(moment.b)) return 'night';
    for (const e of moment.b.enemies.values()) {
      if (ENEMIES[e.kind].family !== 'boss' || !present(moment, moment.a.enemies.get(e.id))) continue;
      const { state, age } = stateAt(moment, e, this.doing);
      return age < (ENEMY_CARDS[e.kind].beneath?.[state] ?? 0) ? 'beneath' : 'boss';
    }
    return 'night';
  }

  private updateBeast(moment: Moment, now: Snapshot, seconds: number): void {
    const { phase, night } = moment.b;
    setScene(phase === Phase.Won ? 'won' : phase === Phase.Lost ? 'lost' : night ? this.nightOf(moment) : 'day');
    this.won = phase === Phase.Won ? this.won + seconds : 0;
    // Victory comes with the sun, and not with the blow.
    const waits = phase === Phase.Won && this.won < SUN_COMES;
    if (!waits && this.journey.starts(0, String(phase))) play(JOURNEY_SOUNDS[PHASES[phase]]);
    const mood = moodOf(now, this.hurry.seen(now.haste > 0, this.drawn));
    // While it swallows, what comes next is that it runs: the trot of being well fed would sound right before.
    const swallows = now.haste > 0 && mood === 'trot';
    if (!swallows && this.beast.starts(0, mood)) play(BEAST_SOUNDS[mood]);
    const { rests } = this.way;
    this.way.step(moment, now, seconds);
    // It has seen the sun come up, and calls as it goes through the pass.
    if (rests && !this.way.rests && this.way.opens) play(NEW_LAND.sound);
    const steps = Math.floor(this.way.steps);
    if (steps > this.steps) play(soundOf(STEP, 0));
    this.steps = steps;
  }
}
