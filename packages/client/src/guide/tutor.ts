import { Deed, Leg, TICK_RATE, type Snapshot } from '@ce/shared';
import { alarmText, bossOf } from '../alerts.ts';
import type { LessonName } from './names.ts';
import { ORDER, orderOf, TEACHES, isOn, pests, type Lesson, type Now, type Place, type Said } from './lessons.ts';

/** What the beast says now. */
export interface Asked extends Said {
  name: LessonName;
  lesson: Lesson;
  at: Place;
  /** How many times it has been done, of those that it takes. */
  done: number;
}

/** An enemy this close is a danger, in units. */
const DANGER = 60;
/** The most that the largest letters take to come out after the news that there is another day or night, in ticks. */
const TURNS = 0.5 * TICK_RATE;
/** Ticks without any until it speaks again, and from when something is learnt until it asks for something else. */
const CALM = 1 * TICK_RATE,
  REST = 0.7 * TICK_RATE;
/** Ticks that something is said for at least, while there is still an occasion for it: less than that nobody reads. */
const HOLDS = 1.5 * TICK_RATE;

/** A danger, and a plant that is about to wake up. */
const isUrgent = (name: LessonName): boolean => name === 'restless' || TEACHES[name].brave === true;
/** Whether there is something that matters more than learning. The alarm says it by itself, and so does a boss. */
const isGrave = (s: Snapshot): boolean => alarmText(s) !== '' || bossOf(s) !== null;

/** Tells when somebody starts to do something, from what they are doing at each moment. */
export class Watch {
  private deed: Deed | null = null;
  private age = 0;

  /** What has just started, or none. What was already being done when it first looks does not count. */
  see(deed: Deed, age: number): Deed {
    const starts = this.deed !== null && deed !== Deed.None && (deed !== this.deed || age < this.age);
    this.deed = deed;
    this.age = age;
    return starts ? deed : Deed.None;
  }
}

/** What to say to this player, and what they know already. It has nothing to do with the page: see guide.ts. */
export class Tutor {
  /** Something is known from now on. `asked`: whether it was what was being said. */
  onLearn: (name: LessonName, asked: boolean) => void = () => {};
  private readonly known: Set<LessonName>;
  private readonly times = new Map<LessonName, number>();
  private before: Snapshot | null = null;
  private asked: Asked | null = null;
  /** What this player did last, and for how many ticks what is said can be read. */
  private last: Deed = Deed.None;
  private read = 0;
  /** Until when nothing else takes its place. */
  private holds = 0;
  /** Until when the letters of another day or night are on their way: the news comes before them. */
  private turns = 0;
  /** Until when it says nothing. */
  private quiet = 0;

  constructor(known: Set<LessonName>) {
    this.known = known;
  }

  /** With each snapshot. `did`: what this player has started to do since the one before. Of another game, or after losing the connection, nothing follows from what there was before. */
  see(one: Omit<Now, 'kept' | 'knows'>, did: Deed): Asked | null {
    const { s } = one,
      { before } = this;
    if (before === s) return this.asked;
    this.before = s;
    if (!isOn(s) || !before || s.tick <= before.tick) {
      this.quiet = this.turns = 0;
      return (this.asked = null);
    }
    const now: Now = { ...one, kept: null, knows: (name) => this.known.has(name) };
    if (s.night !== before.night) this.turns = s.tick + TURNS;
    this.count(now, before, did);
    this.asked = this.choose(now);
    return this.asked;
  }

  /** What was half learnt starts again. */
  forget(): void {
    this.times.clear();
    this.asked = null;
  }

  private count(now: Now, before: Snapshot, did: Deed): void {
    const { s } = now;
    if (did !== Deed.None) this.last = did;
    const { asked } = this;
    if (asked?.lesson.reads) {
      this.read += s.tick - before.tick;
      if (this.read >= asked.lesson.reads * TICK_RATE) this.learn(asked.name, s.tick);
    }
    for (const name of ORDER) {
      const { done, times = 1 } = TEACHES[name];
      if (this.known.has(name) || !done({ ...now, before, did, last: this.last, asked: asked?.name === name }))
        continue;
      const count = (this.times.get(name) ?? 0) + 1;
      this.times.set(name, count);
      if (count >= times) this.learn(name, s.tick);
    }
  }

  private learn(name: LessonName, tick: number): void {
    this.known.add(name);
    const wasAsked = this.asked?.name === name;
    if (wasAsked) this.quiet = tick + REST;
    this.onLearn(name, wasAsked);
  }

  private choose(now: Now): Asked | null {
    const { s, me, x, y } = now;
    // At the village its people already say what there is to do.
    if (now.covered || me.downed || isGrave(s) || (s.leg !== Leg.Road && s.leg !== Leg.Pass)) {
      this.quiet = s.tick + CALM;
      return null;
    }
    const inDanger = pests(s).some((e) => Math.hypot(e.x - x, e.y - y) < DANGER);
    const order = orderOf(now),
      held = this.asked && s.tick < this.holds ? [this.asked.name] : [];
    // What cannot wait goes before it all the same.
    for (const name of [...order.filter(isUrgent), ...held, ...order]) {
      const lesson = TEACHES[name];
      if ((now.waits || s.tick < this.turns) && this.asked?.name !== name) continue;
      if (this.known.has(name) || (!lesson.brave && (inDanger || s.tick < this.quiet))) continue;
      now.kept = this.asked?.name === name ? this.asked.at : null;
      const at = lesson.at(now);
      if (!at) continue;
      if (this.asked?.name !== name) {
        this.read = 0;
        this.holds = s.tick + HOLDS;
      }
      now.kept = at;
      return { name, lesson, at, done: this.times.get(name) ?? 0, ...lesson.say(now) };
    }
    if (inDanger) this.quiet = s.tick + CALM;
    return null;
  }
}
