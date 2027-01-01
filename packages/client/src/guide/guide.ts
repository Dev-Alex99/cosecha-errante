import { ARENA_RX, Deed, MOUTH, PLOTS, Stage, type Snapshot } from '@ce/shared';
import type { Reaction } from '../entities/beast.ts';
import { LESSON_CARDS } from '../entities/lesson.ts';
import { LESSONS, isLeft, learn, learnt } from './names.ts';
import type { Game } from '../game.ts';
import { playerOf, type FrameData } from '../render/moment.ts';
import type { View } from '../render/view.ts';
import { play } from '../sound/audio.ts';
import { OF_THE_GUIDE } from '../sound/lesson.ts';
import type { Library } from '../sound/library.ts';
import { $ } from '../page.ts';
import { Label, isHinted, type Spot } from './label.ts';
import type { Place } from './lessons.ts';
import { Trail } from './trail.ts';
import { Tutor, Watch, type Asked } from './tutor.ts';

/** What it needs of whoever plays. */
export interface Pupil {
  view: View;
  /** The game of now, if there is one. */
  game: () => Game | null;
  controls: { readonly crop: number };
  addSounds: (...theirs: Parameters<Library['add']>) => void;
}

/** An enemy that is followed does not jump from one piece of news to the next: times a second that it gets there. */
const FOLLOWS = 14;
/** The lips of the beast, for what it says of itself: they are out of the screen for whoever is far from them. */
const LIPS: Place = { x: ARENA_RX + 112, y: 20 };
/** What it says of the place of a thing is about the middle of that thing, in units over the ground. */
const OVER = 10;
/** The most that a gesture waits for the one that the beast is making, in ms, and how long it waits for one to start. */
const LATE = 2500,
  SOON = 350;
/** Of each thing that must be seen besides, in units: its heart, a plant that warns with its dial, enemies, players. The rest of the farm matters less. */
const SIZES = {
  heart: { half: 34, high: 36, low: 22 },
  plant: { half: 17, high: 64, low: 12 },
  enemy: { half: 13, high: 24, low: 8 },
  plot: { half: 11, high: 9, low: 9, matters: 0.2 },
  body: { half: 9, high: 24, low: 6 },
  goal: { half: 14, high: 16, low: 8 },
} as const;

/** The name of the land or of the night. If its letters have not arrived, the banner says it. */
const LARGE = '#banner.show > span';
/** What it takes to go away once there is nothing left to teach, in ms. */
const ENDS = 3000;
/** Whoever plays alone may have company in the next game: how often it looks, in ms. */
const RETURNS = 2000;

/** The beast teaches whoever plays, one thing at a time and where it is done. What it says is up to `Tutor`. */
export function startGuide({ view, game, controls, addSounds }: Pupil): void {
  const known = learnt(),
    tutor = new Tutor(known),
    label = new Label(),
    cards = $('#cards');
  /** It takes longer than a frame to paint. While the camera goes down to whoever plays, all of them are for it. */
  let trail: Trail | null = null;
  /** Each one calls once. Those that come and go would never stop. */
  const called = new Set<string>();
  const goal = { x: 0, y: 0 },
    named = { x: 0, y: 0 };
  const watch = new Watch();
  /** What this player has started to do since the last news. */
  let did: Deed = Deed.None,
    told: Snapshot | null = null;
  let asked: Asked | null = null,
    /** The last one that there was: it goes away from where it is. */
    last: Asked | null = null,
    before = performance.now(),
    ends = 0;
  /** What the beast has to do as soon as it is not doing something else, and since when. */
  let due: Reaction | null = null,
    dueAt = 0;
  const spots: Spot[] = [];
  const gesture = (reaction: Reaction): void => {
    due = reaction;
    dueAt = performance.now();
  };
  tutor.onLearn = (name, wasAsked) => {
    for (const one of learn(name)) known.add(one);
    if (!wasAsked || !asked) return;
    label.bloom(asked);
    play(LESSON_CARDS.bud.sound);
    gesture('thanks');
  };

  /** What it eats comes with the news, a little after it is given. */
  function move(now: number): void {
    if (due === null || (due === 'thanks' && now - dueAt < SOON)) return;
    const { beast } = view;
    if (beast.reaction === null) {
      beast.react(due);
      if (due === 'thanks') play(LESSON_CARDS.thanks.sound);
    } else if (now - dueAt < LATE) return;
    due = null;
  }

  /** All that its leaf must leave to be seen. */
  function lookAround(s: Snapshot, { x, y }: FrameData): void {
    spots.length = 0;
    spots.push({ x: 0, y: 0, ...SIZES.heart }, { x, y, ...SIZES.body }, { ...goal, ...SIZES.goal });
    s.plots.forEach(({ stage }, i) => {
      spots.push({ x: PLOTS[i].x, y: PLOTS[i].y, ...(stage === Stage.Restless ? SIZES.plant : SIZES.plot) });
    });
    for (const one of s.enemies.values()) spots.push({ x: one.x, y: one.y, ...SIZES.enemy });
  }

  function aim(at: Place, isNew: boolean, dt: number): void {
    const far = Math.hypot(at.x - goal.x, at.y - goal.y),
      k = isNew || far > 40 ? 1 : 1 - Math.exp(-FOLLOWS * dt);
    // Exactly there in the end: what does not move does not tremble.
    goal.x = far < 0.5 ? at.x : goal.x + (at.x - goal.x) * k;
    goal.y = far < 0.5 ? at.y : goal.y + (at.y - goal.y) * k;
  }

  function listen(g: Game, s: Snapshot, one: FrameData): void {
    const { x, y, me, mine } = one;
    // What this player does is known here before the server says it, and then it is not in its news.
    did = watch.see(mine.deed.deed, mine.deed.age) || did;
    if (s === told) return;
    told = s;
    const before = asked;
    const own = playerOf(s, me);
    asked = own
      ? tutor.see(
          {
            s,
            me: own,
            x,
            y,
            crop: controls.crop,
            seeds: g.where.seeds,
            barn: g.shell.barn,
            covered: !cards.hidden,
            waits: view.travels || document.querySelector(LARGE) !== null,
            // What is at a plot comes before what is thrown.
            mouthReach: one.hintPlot < 0 ? g.stats.mouthReach : 0,
          },
          did,
        )
      : null;
    did = Deed.None;
    lookAround(s, one);
    if (!asked) return;
    if (before?.name === asked.name && asked.done > before.done) play(LESSON_CARDS.bud.sound);
    if (called.has(asked.name)) return;
    called.add(asked.name);
    play((asked.lesson.warns ? LESSON_CARDS.warns : LESSON_CARDS.asks).sound);
    gesture('talk');
  }

  /** From the pause: all of it again, or nothing else. */
  $('#pauseGuide').addEventListener('click', () => {
    known.clear();
    for (const name of learnt()) known.add(name);
    called.clear();
    tutor.forget();
    asked = null;
    wake();
  });

  let next = 0,
    rest: ReturnType<typeof setTimeout> | undefined;
  function wake(): void {
    clearTimeout(rest);
    cancelAnimationFrame(next);
    next = requestAnimationFrame(frame);
  }

  function frame(now: number): void {
    // What it has taught goes back into the ground, and then there is nothing else to do.
    const g = game(),
      s = g?.latest;
    if (isLeft(known, s?.players.length ?? 1)) ends = now + ENDS;
    if (now < ends) next = requestAnimationFrame(frame);
    else if (known.size < LESSONS.length) rest = setTimeout(wake, RETURNS);
    const dt = Math.min(0.1, (now - before) / 1000);
    before = now;
    const seen = g?.drawn;
    if (!s || !seen || document.hidden) return;
    if (!trail && !view.travels) {
      trail = new Trail(view.scene);
      addSounds('game', OF_THE_GUIDE);
    }
    listen(g, s, seen);
    move(now);
    if (asked) {
      const { at, name, lesson } = asked;
      // What is only to be known goes with whoever plays.
      if (lesson.wide === 0) [goal.x, goal.y] = [seen.x, seen.y];
      else aim(at, name !== last?.name, dt);
      last = asked;
    }
    const { up = 0, wide = 0, moves = false } = last?.lesson ?? {};
    const isMine = last !== null && (last.at === MOUTH || wide === 0);
    if (!isMine) [named.x, named.y] = [goal.x, goal.y - OVER];
    label.say(asked, asked !== null && isHinted(asked, seen));
    label.follow(dt, goal, up, isMine ? LIPS : named, spots, view.sight);
    trail?.draw(dt, seen.x, seen.y, asked && wide > 0 ? goal : null, wide, !moves);
  }
  wake();
}
