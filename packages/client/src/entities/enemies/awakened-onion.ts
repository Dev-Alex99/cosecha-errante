import { EnemyKind, SOB, Shot, type StateOf } from '@ce/shared';
import type { ClipName } from '../../art/atlas.ts';
import { fromBlow, play, toBlow } from '../../render/clips.ts';
import type { Act, EnemyCard, LateCards } from '../card.ts';
import { sob, tears } from '../crops/tears.ts';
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

type Card = EnemyCard<StateOf<typeof EnemyKind.Onion>>;
/** Its clips with that many layers less. */
const coat = (less: '' | 1 | 2 | 3 | 4): Card['clips'] => {
  const walk = play(`awakened-onion.walk${less}`),
    wail = `awakened-onion.wail${less}` as const;
  return { walk, loose: walk, gnaw: walk, warn: toBlow(wail), strike: fromBlow(wail) };
};
/** The whole layer goes, however strong the blow was. */
const sheds = (clip: ClipName): Act => ({ show: (fx) => fx.jolt(1), clip, sound: 'onionPeel' });

export const awakenedOnion: Card = {
  clips: coat(''),
  bare: [coat(1), coat(2), coat(3), coat(4)],
  peels: [sheds('awakened-onion.husk'), sheds('awakened-onion.peel')],
  ...AWAKENED,
  birth: { ...AWAKENED.birth, clip: 'awakened-onion.birth' },
  hurt: { ...HURT, clip: 'awakened-onion.hurt' },
  burning: { ...BURNING, show: null, clip: 'awakened-onion.burn' },
  death: { ...AWAKENED_DEATH, clip: 'awakened-onion.peel' },
  rings: { warn: SOB.radius },
  alarms: LOOSE_ALARMS,
  light: AWAKENED_LIGHT,
  sounds: { ...COMMON_SOUNDS, warn: 'onionWarn', ...LOOSE_SOUNDS },
  threatens: { warn: SOB.radius + 20 },
};

/** It bursts out crying: how far it gets, until what stays on the ground is seen. */
const cries: Act = { show: (fx) => fx.jolt(3), clip: 'tears.bursts', sound: 'onionSob' };

export const THE_ONION: LateCards = {
  enemies: { [EnemyKind.Onion]: awakenedOnion },
  shots: { [Shot.Tears]: tears, [Shot.Sob]: sob },
  slams: { [SOB.slam]: cries },
};
