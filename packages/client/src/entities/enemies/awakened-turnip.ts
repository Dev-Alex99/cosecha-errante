import { BURROW, EnemyKind, Shot, type StateOf } from '@ce/shared';
import { fromBlow, play, toBlow } from '../../render/clips.ts';
import type { EnemyCard, LateCards } from '../card.ts';
import { decoy } from '../crops/decoy.ts';
import {
  AWAKENED,
  AWAKENED_DEATH,
  AWAKENED_LIGHT,
  BURNING,
  COMMON_SOUNDS,
  HURT,
  LOOSE_ALARMS,
  LOOSE_SOUNDS,
} from './common.ts';

const walk = play('awakened-turnip.walk');

export const awakenedTurnip: EnemyCard<StateOf<typeof EnemyKind.Turnip>> = {
  clips: {
    walk,
    loose: walk,
    gnaw: walk,
    dig: play('awakened-turnip.dig'),
    under: play('awakened-turnip.under'),
    rise: toBlow('awakened-turnip.leap'),
    snap: fromBlow('awakened-turnip.leap'),
    dizzy: play('awakened-turnip.dizzy'),
  },
  ...AWAKENED,
  birth: { ...AWAKENED.birth, clip: 'awakened-turnip.birth' },
  hurt: { ...HURT, clip: 'awakened-turnip.hurt' },
  burning: { ...BURNING, show: null, clip: 'awakened-turnip.burn' },
  death: { ...AWAKENED_DEATH, clip: 'awakened-turnip.die' },
  rings: { rise: BURROW.radius },
  alarms: LOOSE_ALARMS,
  light: AWAKENED_LIGHT,
  sounds: {
    walk: COMMON_SOUNDS.walk,
    dig: 'turnipDig',
    // Going down is what sounds.
    under: 'silent',
    rise: 'turnipRise',
    snap: 'turnipSnap',
    dizzy: 'turnipDizzy',
    ...LOOSE_SOUNDS,
  },
  threatens: { rise: BURROW.radius + 20 },
};

export const THE_TURNIP: LateCards = {
  enemies: { [EnemyKind.Turnip]: awakenedTurnip },
  shots: { [Shot.Decoy]: decoy },
};
