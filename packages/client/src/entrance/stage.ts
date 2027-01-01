import { OF_THE_SCENE, WITH_THE_SCENE } from '../coming.ts';
import { isKey, keyName } from '../input.ts';
import type * as PlayPart from '../parts/play.ts';
import type * as SoloPart from '../parts/solo.ts';
import { Curtain, sprout } from '../hill/curtain.ts';
import type { Film } from '../prologue.ts';
import type { View } from '../render/view.ts';
import type { Session } from '../session.ts';
import { isMuted, toggleMute } from '../sound/audio.ts';
import { OF_THE_ENTRANCE, OF_THE_HILL } from '../sound/entrance.ts';
import { Entrance, type Page } from './entrance.ts';

/** Of its night, what any night needs. */
const NIGHT = ['day', 'awakened', 'waking', 'night'] as const;
const ITS_SOUNDS = ['hill', 'entrance'] as const;
/** Milliseconds in which the menu takes its place. */
const LEAVES = 250;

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

/** What goes over the picture, and the light of the sun. */
class Stage extends Curtain implements Page {
  private readonly loud = document.createElement('button');

  constructor() {
    super('entrance', document.body);
    const { loud } = this;
    loud.className = 'loud';
    loud.textContent = `Con sonido (${keyName('mute')})`;
    sprout(loud);
    this.skip.before(loud);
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

  shine(front: number, glow: number): void {
    this.set('--front', Math.max(0, Math.min(1.5, front)));
    this.set('--glow', front > 0 ? glow : 0);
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
  library.add('hill', OF_THE_HILL);
  library.add('entrance', OF_THE_ENTRANCE);
  for (const occasion of ITS_SOUNDS) library.bringNow(occasion);
}

export { OF_THE_ENTRANCE as made };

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
    stage.close(LEAVES);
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
        stage.close(LEAVES);
      } finally {
        try {
          scene.close();
        } finally {
          letGo();
          // The one that is on its way still arrives.
          void view.later.want([]).then(letGo);
          for (const occasion of ITS_SOUNDS) session.sound?.library.leave(occasion);
        }
      }
    },
  } as Film & { time: number };
}
