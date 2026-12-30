import { CROPS, TICK_RATE } from '@ce/shared';
import type { ClipName } from '../../art/atlas.ts';
import type { Light } from '../../render/lights.ts';
import type { Cue } from '../../sound/audio.ts';
import type { UpgradeCard } from '../card.ts';

const seconds = (patience: number): number => Math.round((CROPS[0].restless * patience) / TICK_RATE);

export const patience: UpgradeCard = {
  icon: 'upgrade.patience',
  text: (before, after) =>
    `Lo que riegas aguanta inquieto ${seconds(after.patience)} s y no ${seconds(before.patience)}`,
};

/** The wicker around what somebody with patience watered: how it is woven, how it stays and how it goes. */
export const CRADLE = {
  woven: 'cradle.woven',
  still: 'cradle.still',
  /** While the plant wants to come out. */
  holds: 'cradle.holds',
  /** With the plant. */
  opens: 'cradle.opens',
  sound: 'cradle',
  /** Of its sap. */
  light: { radius: 20, color: 0xc8f06a, night: 0.3, halo: 0, up: 2 },
} as const satisfies Record<'woven' | 'still' | 'holds' | 'opens', ClipName> & { sound: Cue; light: Light };
