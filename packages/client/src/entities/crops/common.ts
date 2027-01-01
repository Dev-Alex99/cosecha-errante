import { MOUTH } from '@ce/shared';
import type { ClipName } from '../../art/atlas.ts';
import { play, toBlow } from '../../render/clips.ts';
import type { Fx } from '../../render/fx.ts';
import type { Light } from '../../render/lights.ts';
import type { Cue } from '../../sound/audio.ts';
import type { Reaction } from '../beast.ts';
import type { Act, CropCard, ShotCard } from '../card.ts';

// What every crop shares.

/** From the ground to what a player holds. */
export const CHEST = 5;

type Fruit = 'corn' | 'chili' | 'pumpkin' | 'onion';
const RIPE: Light = { radius: 24, color: 0xffe28a, night: 0.35, halo: 0.22, up: 4 };
/** What every crop has with the same names. `color`: that of its light when it is about to wake up. */
export const plantClips = (
  fruit: Fruit,
  color: number,
): Pick<CropCard, 'clips' | 'waking' | 'endings' | 'pickup' | 'lights'> => ({
  clips: {
    dry: play(`${fruit}.dry`),
    sprout: play(`${fruit}.sprout`),
    tall: play(`${fruit}.tall`),
    ripe: play(`${fruit}.ripe`),
    restless: play(`${fruit}.restless`),
  },
  waking: {
    rises: play(`waking-${fruit}.rises`),
    bursts: play(`waking-${fruit}.bursts`),
    gathers: toBlow(`waking-${fruit}.gathers`),
    ring: `waking-${fruit}.ring`,
    face: `waking-${fruit}.face`,
    color,
  },
  endings: {
    harvested: `${fruit}.harvested`,
    eaten: `${fruit}.eaten`,
    awaken: `waking-${fruit}.wakes`,
  },
  pickup: {
    lie: play(`${fruit}.lie`),
    last: play(`${fruit}.last`),
    drop: { show: null, clip: 'crop.drop', sound: 'drop' },
    // Onto those that were already there.
    joins: {
      show: (fx, x, y) => fx.add(`${fruit}.lie`, x, y - 26, { vy: 40, g: 520, life: 0.2 }),
      clip: 'crop.drop',
      sound: 'drop',
    },
    // From then on it is drawn as `last`.
    expiring: { show: null, clip: null, sound: 'expiring' },
    lost: { show: null, clip: `${fruit}.lost`, sound: 'wither' },
  },
  lights: {
    dry: null,
    sprout: null,
    tall: null,
    ripe: RIPE,
    // It grows with what the plant does.
    restless: { radius: 40, color, night: 0.65, halo: 0.42, up: 4 },
  },
});

/** How what it is given goes over its eye and into its open mouth, whole until it shuts on it: see `SWALLOWS`. */
const GIVEN = { from: { x: MOUTH.x + 26, y: -6 }, vx: 270, vy: -370, g: 1981, life: 0.43 } as const;

/** What is different from the one in the middle. `back`: how far behind it starts. */
interface Toss {
  back?: number;
  vx?: number;
  vy?: number;
  g?: number;
}
export function toss(fx: Fx, clip: ClipName, { back = 0, vx = GIVEN.vx, vy = GIVEN.vy, g = GIVEN.g }: Toss = {}): void {
  fx.add(clip, GIVEN.from.x - back, GIVEN.from.y, { vx, vy, g, life: GIVEN.life, whole: true });
}

/** Its mouth shuts on it. Each crop does something else to it. */
export const given = (fruit: Fruit, beast: Reaction, sound: Cue): Act => ({
  show: (fx) => toss(fx, `${fruit}.lie`),
  clip: null,
  beast,
  sound,
});

/** It lands on its shut mouth, higher and further out, and falls to pieces there. */
export const refused = (fruit: 'corn' | 'chili' | 'pumpkin'): Act => ({
  show: (fx) => toss(fx, `${fruit}.lie`, { vx: 284, g: 1852 }),
  clip: `full-beast.${fruit}Crumbs`,
  beast: 'refuse',
  sound: 'beastFull',
});

export const PLANT_SOUNDS = {
  // Planting and watering it already sound.
  dry: 'silent',
  sprout: 'silent',
  tall: 'silent',
  ripe: 'ripe',
} as const satisfies Record<string, Cue>;

/** A shot that makes no light and no sound, with nothing behind it: where it ends, somebody else says what comes of it. */
export const QUIET_SHOT = {
  light: null,
  sound: 'silent',
  spent: { show: null, clip: null, sound: 'silent' },
  lands: null,
  through: null,
  tail: null,
} as const satisfies Partial<ShotCard>;
