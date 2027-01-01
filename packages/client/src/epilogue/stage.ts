import { OF_THE_SCENE } from '../coming.ts';
import { Curtain } from '../hill/curtain.ts';
import { ease } from '../hill/curves.ts';
import { isForUs } from '../prologue.ts';
import { play } from '../sound/audio.ts';
import { Arrives } from './arrives.ts';
import { Falls } from './falls.ts';
import { peopleOf } from './last.ts';
import { lastBeat } from './heart.ts';
import { FALLS, SCRIPTS, type Script, type TellLast } from './script.ts';

export { OF_THE_HILL as made } from '../sound/entrance.ts';

/** Milliseconds in which whoever was still fighting has not asked for anything. */
const STILL_FIGHTING = 700;
/** Milliseconds in which the tree takes its place. */
const LEAVES = 350;
/** Seconds in which the bars come, and in which it goes into the light or the dark of the tree. */
const OPENS = 0.5,
  SHUTS = 0.45;
/** Of each still picture, seconds in which it comes out of the dark and goes back to it. */
const FADES = 0.4;

/** What is read at that moment. */
export const wordsAt = ({ words }: Script, time: number): string =>
  words.find(([from, to]) => time >= from && time < to)?.[2] ?? '';

/** Without movement, after so many seconds: which moment is seen, and how dark it is. Null once it is over. */
export function stillAt({ stills }: Script, seconds: number): { time: number; dark: number } | null {
  let from = 0;
  for (const [time, lasts] of stills) {
    const to = from + lasts;
    if (seconds < to) return { time, dark: Math.max(0, 1 - Math.min(seconds - from, to - seconds) / FADES) };
    from = to;
  }
  return null;
}

export const tellLast: TellLast = (view, box, { won, ...ended }, over) => {
  const { assets, scene: at } = view,
    { calm } = at;
  const has = (name: 'colossus.shell' | 'sleeper.ice'): boolean => assets.clip(name).layers.body !== undefined;
  if (!has('colossus.shell') || !has('sleeper.ice')) return null;
  const script = won ? SCRIPTS.won : SCRIPTS.lost,
    people = peopleOf(ended.colors);
  const last = won
    ? new Arrives(assets, calm, people, ended.biome, ended.village)
    : new Falls(assets, calm, people, ended.biome);
  const curtain = new Curtain('epilogue', box);
  curtain.el.classList.toggle('won', won);
  box.classList.add('filmed');
  curtain.el.focus();

  const since = performance.now(),
    gone = new AbortController();
  // From above, where it was being played. Whoever has asked for less movement goes straight to the two pictures.
  let heart = won || calm ? null : lastBeat(view, curtain.el);
  let time = 0,
    before = since,
    cue = 0,
    asked = 0;

  const close = (): void => {
    if (gone.signal.aborted) return;
    gone.abort();
    cancelAnimationFrame(asked);
    box.classList.remove('filmed');
    heart?.close();
    view.show(null);
    curtain.cover(1);
    curtain.close(LEAVES);
    last.destroy();
    for (const name of OF_THE_SCENE) view.release(name);
    // Not again until the next journey gets there: what was wanted is asked for whenever a game starts.
    void view.later.want([]);
  };
  const leave = (): void => {
    if (gone.signal.aborted) return;
    close();
    over();
  };

  /** False when it is over. */
  const tell = (dt: number): boolean => {
    time += dt;
    curtain.step(dt);
    const still = calm ? stillAt(script, time) : null;
    if (calm ? !still : time >= script.lasts) return false;
    const now = still?.time ?? time;
    for (; cue < script.cues.length && script.cues[cue][0] <= now; cue++) if (!calm) play(script.cues[cue][1]);
    curtain.say(wordsAt(script, now));
    curtain.frame(ease(time, 0, OPENS));
    if (heart && now < FALLS.seen) {
      heart.draw(now);
      return true;
    }
    heart?.close();
    heart = null;
    view.show(last.root);
    const opens = won || still ? 0 : 1 - ease(time, FALLS.seen, FALLS.seen + SHUTS);
    curtain.cover(still ? still.dark : Math.max(opens, ease(time, script.lasts - SHUTS, script.lasts)));
    last.draw(now, innerWidth, innerHeight);
    return true;
  };
  const frame = (now: number): void => {
    asked = requestAnimationFrame(frame);
    const dt = Math.max(0, Math.min(0.1, (now - before) / 1000));
    before = now;
    try {
      if (!tell(dt)) leave();
    } catch (cause) {
      // What fails in one of its frames would fail in the next one too.
      reportError(cause);
      leave();
    }
  };

  /** A press that started before it, or while whoever was fighting had not seen it yet, asks for nothing. */
  const isLate = (e: Event): boolean => e.timeStamp - since >= STILL_FIGHTING;
  const pressed = new Set<number>(),
    how = { signal: gone.signal, capture: true };
  const swallow = (e: Event): void => {
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  addEventListener(
    'keydown',
    (e) => {
      if (!isForUs(e)) return;
      swallow(e);
      // One that was already down repeats itself.
      if (!e.repeat && isLate(e)) leave();
    },
    how,
  );
  addEventListener(
    'pointerdown',
    (e) => {
      if (isLate(e)) pressed.add(e.pointerId);
    },
    how,
  );
  addEventListener(
    'click',
    (e) => {
      swallow(e);
      // The screen readers press without having pressed any point.
      if (e.detail === 0 ? isLate(e) : pressed.size > 0) leave();
    },
    how,
  );

  tell(0);
  asked = requestAnimationFrame(frame);
  return {
    close,
    // For the tools, which go to any moment of it.
    get time() {
      return time;
    },
    set time(to: number) {
      time = to;
    },
  };
};
