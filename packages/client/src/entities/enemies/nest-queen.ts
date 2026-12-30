import { QUEEN, type EnemyKind, type StateOf } from '@ce/shared';
import { RAMPS, colour } from '../../art/palette.ts';
import { fromBlow, play, toBlow } from '../../render/clips.ts';
import type { Flash } from '../../render/lights.ts';
import type { EnemyCard } from '../card.ts';
import { BURNING, HURT } from './common.ts';

const LEAF = colour(RAMPS.leaf[3]);
const FALLS: Flash = { radius: 190, color: 0xffd98a, night: 1, halo: 0.6, up: 20, seconds: 1.4 };

/** Her drawings and sounds are borrowed or provisional until issue #101. */
export const nestQueen: EnemyCard<StateOf<typeof EnemyKind.NestQueen>> = {
  clips: {
    climb: play('nest-queen.climb'),
    dive: play('nest-queen.dive'),
    walk: play('nest-queen.walk', 'nest-queen.rest'),
    eat: play('nest-queen.eat'),
    swallow: play('nest-queen.swallow'),
    reel: play('nest-queen.reel'),
    raise: toBlow('nest-queen.raise'),
    slam: fromBlow('nest-queen.raise'),
    gape: toBlow('nest-queen.gnaw'),
    bite: fromBlow('nest-queen.gnaw'),
  },
  // She climbs, which is her first state and has its own.
  birth: { clip: null, sound: 'silent' },
  // Stones hardly do anything to her: they sound like on a nest.
  struck: {
    show: (fx, x, y, damage) => damage > 0 && fx.number(x, y - 20, damage),
    clip: (damage) => (damage > QUEEN.grip ? 'blow.plant' : 'nest.ping'),
    sound: (damage) => (damage > QUEEN.grip ? 'hitPlant' : 'bounce'),
  },
  hurt: { ...HURT, clip: 'nest-queen.hurt' },
  burning: { ...BURNING, clip: 'nest-queen.burn' },
  death: {
    show(fx, x, y) {
      fx.jolt(6);
      fx.flash(x, y, FALLS);
    },
    clip: 'nest-queen.die',
    sound: 'nestBreak',
  },
  rings: { raise: QUEEN.slam },
  alarms: { gape: true },
  light: { radius: 70, color: 0xb08cff, night: 0.55, halo: 0.12, up: 24 },
  words: {
    comes: '¡La Reina del nido! No amanece hasta que caiga',
    name: 'la Reina',
    tips: {
      eat: 'Comer la cura: un disparo de cultivo se lo quita de la boca, una piedra no',
      swallow: 'La Reina ha recuperado vida. Sin plantas maduras no tiene qué comer',
      dive: 'La Reina se esconde: vuelve a subir por otro lado',
      gape: '¡La Reina muerde el corazón!',
    },
  },
  goesOn: {
    eat: (fx, x, y) => fx.puff(x, y + QUEEN.behind, LEAF, 2, 46, 90),
    swallow: (fx, x, y) => fx.puff(x, y - 26, LEAF, 2, 26, -60),
  },
  sounds: {
    climb: 'assault',
    dive: 'nestBreak',
    walk: 'silent',
    eat: 'locustEat',
    swallow: 'feed',
    reel: 'nestBreak',
    raise: 'pumpkinWarn',
    // The event of each of the two blows already sounds.
    slam: 'silent',
    gape: 'gnaw',
    bite: 'silent',
  },
  threatens: { raise: QUEEN.slam },
};
