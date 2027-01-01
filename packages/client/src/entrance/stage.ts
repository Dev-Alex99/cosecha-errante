import { OF_THE_SCENE, WITH_THE_SCENE } from '../coming.ts';
import { isKey, keyName } from '../input.ts';
import type * as PlayPart from '../parts/play.ts';
import type * as SoloPart from '../parts/solo.ts';
import type { Film } from '../prologue.ts';
import type { View } from '../render/view.ts';
import type { Session } from '../session.ts';
import { isMuted, toggleMute } from '../sound/audio.ts';
import { OF_THE_ENTRANCE } from '../sound/entrance.ts';
import { Entrance, type Page } from './entrance.ts';

/** Of its night, what any night needs. */
const NIGHT = ['day', 'awakened', 'waking', 'night'] as const;
/** Milliseconds in which the menu takes its place. */
const LEAVES = 250;

/** Seconds without moving the mouse after which what can be pressed hides less of the picture. */
const CALMS = 3;

/** What the scene needs of everything that comes after the menu. */
export interface Needs {
  view: View;
  session: Session;
  play: Pick<typeof PlayPart, 'Game'>;
  /** The simulation, when it has arrived. Null if it does not. */
  solo: () => Promise<Pick<typeof SoloPart, 'GameHost'> | null>;
  /** Nobody waits for it any more. */
  signal: AbortSignal;
}

/** What goes over the picture: the bars, the words, the light and the two things that can be pressed. */
class Stage implements Page {
  private readonly el = document.createElement('div');
  private readonly words = document.createElement('p');
  private readonly loud = document.createElement('button');
  /** Since the mouse moved. */
  private still = 0;
  private readonly said: Record<string, number> = {};

  constructor() {
    const { el, words, loud } = this,
      skip = document.createElement('button');
    el.id = 'entrance';
    words.role = 'status';
    loud.className = 'loud';
    loud.textContent = `Con sonido (${keyName('mute')})`;
    skip.textContent = 'Saltar';
    el.append(words, loud, skip);
    document.body.append(el);
    el.addEventListener('pointermove', () => {
      this.still = 0;
    });
    // Without a gesture the browser does not let anything sound, and whoever looks does not know.
    loud.hidden = (navigator.userActivation?.hasBeenActive ?? false) && !isMuted();
  }

  /** Any gesture lets the page sound (see prologue.ts): this one asks for nothing else. Afterwards it mutes it. */
  takes(e: Event): boolean {
    const { loud } = this,
      isKeys = e instanceof KeyboardEvent;
    const isMute = isKeys && isKey('mute', e.code);
    const isButton = e.target === loud && (!isKeys || e.key === 'Enter' || e.key === ' ');
    if (!isMute && !isButton) return false;
    e.stopImmediatePropagation();
    if (loud.hidden || isMuted()) toggleMute();
    loud.hidden = !isMuted();
    return true;
  }

  step(dt: number): void {
    this.still += dt;
    const isCalm = this.still > CALMS;
    if (isCalm !== this.el.classList.contains('calm')) this.el.classList.toggle('calm', isCalm);
  }

  say(words: string): void {
    if (this.words.textContent !== words) this.words.textContent = words;
  }
  cover(dark: number): void {
    this.set('--dark', dark);
  }
  shine(front: number, glow: number): void {
    this.set('--front', Math.max(0, Math.min(1.5, front)));
    this.set('--glow', front > 0 ? glow : 0);
  }
  frame(bars: number): void {
    this.set('--bars', bars);
  }
  private set(name: string, much: number): void {
    if (this.said[name] === much) return;
    this.said[name] = much;
    this.el.style.setProperty(name, much.toFixed(3));
  }

  close(): void {
    const { el } = this;
    this.say('');
    el.inert = true;
    el.animate({ opacity: [1, 0] }, { duration: LEAVES, fill: 'forwards' }).onfinish = () => el.remove();
  }
}

/** How many times it has been told. What the last one uses is not let go because of one before. */
let told = 0;

/**
 * Its sounds, when they come. Apart from the scene: the trace of whatever is given up while it waits keeps all that is
 * known here, and the whole scene would stay in memory with it.
 */
async function hear(session: Session, how: { isOver: boolean }): Promise<void> {
  await session.parts.want(WITH_THE_SCENE);
  if (how.isOver || !session.sound) return;
  const { library } = session.sound;
  library.add('entrance', OF_THE_ENTRANCE);
  library.bringNow('entrance');
}

/** The scene, ready to start. Null if something that it cannot do without has not come. */
export async function openScene({ view, session, play, solo, signal }: Needs): Promise<Film | null> {
  const [host] = await Promise.all([solo(), view.later.want(OF_THE_SCENE.slice(0, 1))]);
  const { cast, assets } = view;
  if (signal.aborted || !host || !cast || !assets.clip('colossus.shell').layers.body) return null;
  void view.later.want([...OF_THE_SCENE, ...NIGHT]);
  const mine = ++told;
  const how = { isOver: false };
  const letGo = (): void => {
    if (mine === told) for (const name of OF_THE_SCENE) view.release(name);
  };
  void hear(session, how);
  const stage = new Stage();
  let scene: Entrance;
  try {
    scene = new Entrance(view, { Game: play.Game, GameHost: host.GameHost, cast }, stage);
  } catch (cause) {
    // Or it would stay over the menu.
    stage.close();
    throw cause;
  }
  return {
    // For the tools, which go to any moment of it.
    get time() {
      return scene.time;
    },
    set time(to: number) {
      scene.time = to;
    },
    frame(dt) {
      stage.step(dt);
      return scene.frame(dt);
    },
    takes: (e) => stage.takes(e),
    close() {
      how.isOver = true;
      // Whatever fails in one of them, the rest is let go too.
      try {
        stage.close();
      } finally {
        try {
          scene.close();
        } finally {
          letGo();
          // The one that is on its way still arrives.
          void view.later.want([]).then(letGo);
          session.sound?.library.leave('entrance');
        }
      }
    },
  } as Film & { time: number };
}
