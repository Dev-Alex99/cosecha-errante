import type { ClipName } from '../../art/atlas.ts';
import type { Overlay } from '../../render/clips.ts';
import type { Flash, Light } from '../../render/lights.ts';
import type { Cue } from '../../sound/audio.ts';
import type { Act, Burning, EnemyCard } from '../card.ts';

// What several enemies share. What only one has is in its own file.

export const COMMON_SOUNDS = {
  // It begins each time that something else ends, and with 48 at once it would cover the warnings.
  walk: 'silent',
  // What it hits, or the shot that leaves, is what sounds.
  strike: 'silent',
} as const satisfies Record<string, Cue>;

/** Of the awakened plants that nobody attends. */
export const LOOSE_ALARMS = { loose: true, gnaw: true } as const;
export const LOOSE_SOUNDS = { loose: 'loose', gnaw: 'gnaw' } as const satisfies Record<string, Cue>;

export const HURT: Overlay = { tint: 0xff8a80 };

/** The same for whoever burns. */
export const BURNING: Burning = {
  show: (fx, x, y) => fx.puff(x, y - 6, 0xffa030, 1, 16),
  light: { radius: 40, color: 0xff8030, night: 0.8, halo: 0.5, up: 5 },
  sound: 'burn',
};

const blow = (sound: Cue, clip: ClipName): Act => ({
  show: (fx, x, y, damage) => fx.number(x, y, damage),
  clip,
  sound,
});
/** What every parasite and every awakened plant has for now. */
export const PARASITE: Pick<EnemyCard, 'birth' | 'struck' | 'burning'> = {
  birth: { sound: 'hatch' },
  struck: blow('hit', 'blow.parasite'),
  burning: BURNING,
};
export const AWAKENED: Pick<EnemyCard, 'birth' | 'struck' | 'burning'> = {
  // The event of waking up already sounds.
  birth: { sound: 'silent' },
  struck: blow('hitPlant', 'blow.plant'),
  burning: BURNING,
};

export const burst = (tint: number): EnemyCard['death'] => ({
  show(fx, x, y) {
    fx.puff(x, y - 5, tint, 12, 85);
    fx.add('ring', x, y - 4, { from: 0.05, to: 0.4, life: 0.22 });
  },
  sound: 'kill',
});
export const PARASITE_DEATH = burst(0x8a559f);
/** Seconds that the sap takes to get to the heart, and how each drop leaves: aside, up, and how much later it arrives. */
const SAP_TRIP = 0.8;
const SAP_DROPS = [
  [0, 10, 0],
  [-7, 4, 0.12],
  [7, 5, 0.24],
] as const;
const SAP_FALL = 160;
const SAP_FLASH: Flash = { radius: 54, color: 0xcfe37a, night: 0.6, halo: 0.25, up: 0, seconds: 0.35 };
/** What follows each drop: how big, and how much later it arrives. They leave together and draw its way. */
const SAP_TAIL = [
  [1, 0],
  [0.7, 0.05],
  [0.5, 0.1],
  [0.3, 0.15],
] as const;
/** Its sap flies to the heart. How it falls apart is the clip of each one. */
export const AWAKENED_DEATH = {
  show(fx, x, y) {
    fx.puff(x, y - 8, 0xe0ee85, 10, 60, 90);
    fx.flash(x, y, SAP_FLASH);
    for (const [aside, up, late] of SAP_DROPS)
      for (const [size, behind] of SAP_TAIL) {
        const life = SAP_TRIP + late + behind;
        // Up and down again, to the middle of the heart, which is where the world starts.
        const vy = -(y - up) / life - (SAP_FALL * life) / 2;
        fx.add('sap.drop', x + aside, y - up, { vx: -(x + aside) / life, vy, g: SAP_FALL, life, from: size, to: size });
      }
  },
  sound: 'kill',
} satisfies EnemyCard['death'];

export const AWAKENED_LIGHT: Light = { radius: 46, color: 0xffbe5a, night: 0.6, halo: 0, up: 6 };
