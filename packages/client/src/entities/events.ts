import { Ev, MOUTH, type CropKind, type EnemyKind, type GameEvent } from '@ce/shared';
import type { Act } from './card.ts';
import { boom } from './crops/pumpkin.ts';
import { slam } from './enemies/awakened-pumpkin.ts';
import { eaten } from './enemies/locust.ts';
import { pictureOf } from '../render/clips.ts';
import { CROP_CARDS, ENEMY_CARDS } from './index.ts';

type EventKind = (typeof Ev)[keyof typeof Ev];

const DONE_BY_SOMEONE: Act = { show: null, clip: null, sound: 'silent' };

const fruit = (crop: number) => pictureOf(CROP_CARDS[crop as CropKind].pickup.lie);

/** All of them but the blows an enemy takes and its death, which are in its card. */
const EVENT_CARDS: Readonly<Record<Exclude<EventKind, typeof Ev.Kill | typeof Ev.Hit>, Act>> = {
  [Ev.Boom]: boom,
  [Ev.Plant]: {
    show: (fx, x, y) => fx.puff(x, y, 0x7b4e33, 6, 34, 60),
    sound: 'plant',
  },
  [Ev.Water]: {
    show: (fx, x, y) => fx.puff(x, y - 6, 0x6fc7d1, 10, 40, 120),
    sound: 'water',
  },
  [Ev.Harvest]: {
    show(fx, x, y, crop) {
      fx.puff(x, y - 6, 0x9ce070, 8, 55);
      fx.add(fruit(crop), x, y - 8, { vy: -38, life: 0.5, from: 1, to: 0.8 });
    },
    sound: 'harvest',
  },
  [Ev.Feed]: {
    show(fx, x, y, crop) {
      fx.add(fruit(crop), MOUTH.x + 26, 0, { vx: 90, life: 0.4, from: 1, to: 0.4 });
      fx.puff(x + 20, y, 0xffe28a, 5, 40);
    },
    beast: 'eat',
    sound: 'feed',
  },
  [Ev.Awaken]: {
    show(fx, x, y) {
      fx.jolt(4);
      fx.puff(x, y, 0x7b4e33, 16, 90, 90);
      fx.add('ring', x, y, { from: 0.1, to: 0.8, life: 0.4, tint: 0xff5040 });
    },
    sound: (crop) => CROP_CARDS[crop as CropKind].sounds.awaken,
  },
  [Ev.PlayerHurt]: {
    show: (fx, x, y) => fx.puff(x, y - 6, 0xe5483f, 8, 70),
    sound: 'hurt',
  },
  [Ev.Down]: {
    show: (fx, x, y) => fx.puff(x, y, 0xffffff, 14, 60),
    sound: 'down',
  },
  [Ev.Revive]: {
    show: (fx, x, y) => fx.add('ring', x, y, { from: 0.1, to: 0.7, life: 0.4, tint: 0x9ce070 }),
    sound: 'revive',
  },
  [Ev.HeartHurt]: {
    show(fx) {
      fx.jolt(3);
      fx.puff(0, -8, 0xe5483f, 8, 70);
    },
    beast: 'pain',
    sound: 'heart',
  },
  [Ev.Eaten]: eaten,
  [Ev.Slam]: slam,
  // The sky changes by itself.
  [Ev.Night]: { show: null, clip: null, sound: 'night' },
  [Ev.Dawn]: { show: null, clip: null, sound: 'dawn' },
  [Ev.Pickup]: {
    show: (fx, x, y) => fx.puff(x, y - 4, 0xffe28a, 4, 30),
    sound: 'pickup',
  },
  // Whoever does these is seen and heard doing them: they are in the cards of the players and of the crops.
  [Ev.Dash]: DONE_BY_SOMEONE,
  [Ev.Shoot]: DONE_BY_SOMEONE,
  [Ev.Flame]: DONE_BY_SOMEONE,
};

/** `onlyKnown` (known.ts) leaves only events, enemies and crops that are here. */
export function cardOf({ type, a, target }: GameEvent): Act {
  if (type === Ev.Kill) return ENEMY_CARDS[a as EnemyKind].death;
  if (type === Ev.Hit) return ENEMY_CARDS[target as EnemyKind].struck;
  return EVENT_CARDS[type as keyof typeof EVENT_CARDS];
}
