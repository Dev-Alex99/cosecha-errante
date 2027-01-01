import { RAMPS } from '../art/palette.ts';
import type { Bits } from '../growth/bits.ts';
import type { Cue } from '../sound/audio.ts';

/** How something of the interface moves once. `css` is that style.css already does it. */
export type ScreenMotion = 'css' | { frames: Keyframe[]; ms: number };

export interface ScreenCard {
  sound: Cue;
  /** Null if there is nothing to move. Without it, it is still to be done: `pnpm arte faltan` lists it. */
  motion?: ScreenMotion | null;
  /** What comes off it. */
  bits?: Bits;
}

// With `transform`, because style.css already puts some of them in their place with `translate`. They are short, and what
// says something can be read from the start.
const press: ScreenMotion = { frames: [{ scale: 0.94 }, { scale: 1 }], ms: 120 };
/** No. */
const shake: ScreenMotion = {
  frames: ['0', '-4px', '4px', '-3px', '2px', '0'].map((x) => ({ transform: `translateX(${x})` })),
  ms: 220,
};
/** Look here. */
const swell: ScreenMotion = {
  frames: [{ scale: 1 }, { scale: 1.07 }, { scale: 1 }, { scale: 1.05 }, { scale: 1 }],
  ms: 420,
};
/** Lit from inside, and back. */
const glow: ScreenMotion = { frames: [{ filter: 'brightness(1.7)' }, { filter: 'none' }], ms: 500 };
const PETALS = { colors: RAMPS.locustWing.slice(1), many: 14, wide: 60, up: 34, down: 70, ms: 1300 };
const enter: ScreenMotion = { frames: [{ transform: 'translateY(-10px)' }, { transform: 'none' }], ms: 140 };

/** All that happens in the interface, outside the world. `Hud.mark` shows each one on whatever it is about. */
export const SCREEN_CARDS = {
  accept: { sound: 'accept', motion: press },
  cancel: { sound: 'cancel', motion: press },
  /** A form that cannot be sent, a room that does not exist, no server. */
  fail: { sound: 'denied', motion: shake },
  /** The window of the room, of the end or of the volume. */
  open: { sound: 'open', motion: enter },
  // It is gone at once.
  close: { sound: 'silent', motion: null },
  choose: { sound: 'choose', motion: { frames: [{ transform: 'translateY(-5px)' }, { transform: 'none' }], ms: 130 } },
  /** In the menu, the flower of what is about to be chosen opens. It grows by itself: see growth/menu.ts. */
  bloom: { sound: 'choose', motion: null },
  /** What brings the others to a room is ready to be sent to them. */
  copied: { sound: 'choose', motion: press },
  /** The key does nothing now: nothing left of that crop, or nothing to do with it there. */
  denied: { sound: 'denied', motion: shake },
  /** The number of a crop in the store goes up or down. What was done to get there already sounds. */
  gain: {
    sound: 'silent',
    motion: {
      frames: [
        { transform: 'translateY(-4px)', filter: 'brightness(1.7)' },
        { transform: 'none', filter: 'none' },
      ],
      ms: 240,
    },
  },
  spend: { sound: 'silent', motion: { frames: [{ transform: 'translateY(3px)' }, { transform: 'none' }], ms: 110 } },
  /** It was the last one. */
  last: {
    sound: 'last',
    motion: {
      frames: [{ filter: 'brightness(2)' }, { filter: 'none' }, { filter: 'brightness(1.6)' }, { filter: 'none' }],
      ms: 420,
    },
  },
  full: { sound: 'full', motion: swell },
  /** The team has one sap more. */
  sap: { sound: 'sap', motion: swell },
  /** There is an upgrade to choose, and it waits. */
  offer: { sound: 'offer', motion: swell },
  /** One of the cards is chosen. What it does is seen on whoever takes it. */
  take: { sound: 'accept', motion: press },
  /** Its flower loses the petals at once, and all three go back into the beast. */
  pick: { sound: 'silent', motion: 'css', bits: { ...PETALS, many: 18, wide: 110, up: 80 } },
  /** The beast gets food. It already sounds when it eats. */
  fed: {
    sound: 'silent',
    motion: glow,
    bits: { colors: RAMPS.corn.slice(2), many: 8, wide: 14, up: 16, down: 8, ms: 600 },
  },
  /** Its food gets past the mark of the flower. The beast itself sounds. */
  content: { sound: 'silent', motion: swell, bits: PETALS },
  /** And back under it: the flower droops and shuts. */
  discontent: {
    sound: 'silent',
    motion: {
      frames: ['0', '16deg', '-7deg', '0'].map((turn) => ({ transform: `rotate(${turn})`, transformOrigin: 'bottom' })),
      ms: 700,
    },
  },
  /** The bar of the journey is about something else: the pass, the last night or the dawn. Each one already sounds. */
  leg: { sound: 'silent', motion: swell },
  /** One of its parts is over, and its bud opens. The pass already sounds. */
  stretch: {
    sound: 'silent',
    motion: swell,
    bits: { colors: [RAMPS.straw[3], RAMPS.straw[4]], many: 8, wide: 30, up: 14, down: 22, ms: 900 },
  },
  /** Somebody bites the heart, which already sounds: its life trembles in the corner. */
  bitten: { sound: 'silent', motion: shake },
  heartLow: { sound: 'heartLow', motion: 'css' },
  // Its belly, as when it asks for food.
  foodLow: { sound: 'beastRumble', motion: 'css' },
  /** Whoever plays has been hit, which already sounds: pieces of the leaf that withers. */
  hurt: {
    sound: 'silent',
    motion: glow,
    bits: { colors: [...RAMPS.leaf.slice(1), RAMPS.straw[2]], many: 6, wide: 16, up: 12, down: 34, ms: 700 },
  },
  lifeLow: { sound: 'lifeLow', motion: 'css' },
  /** A plant goes for the heart and nobody attends it. */
  alarm: { sound: 'alarm', motion: swell },
  /** A boss has gone down to one of its marks. What it does then already sounds. */
  phase: { sound: 'silent', motion: swell },
  /** It has fallen, and its root flowers. So does that. */
  falls: { sound: 'silent', motion: null },
  /** Somebody comes over that edge: `Ev.Assault` already sounds. */
  front: { sound: 'silent', motion: swell },
  /** Whoever makes a banner appear already sounds. */
  banner: { sound: 'silent', motion: 'css' },
  /** The connection is lost, and it is back. */
  offline: { sound: 'leave', motion: enter },
  // Its notice goes away.
  online: { sound: 'join', motion: null },
} as const satisfies Readonly<Record<string, ScreenCard>>;
export type ScreenMoment = keyof typeof SCREEN_CARDS;
