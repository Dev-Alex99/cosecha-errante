import { Ev, MOUTH, type CropKind, type EnemyKind, type GameEvent } from '@ce/shared';
import type { EventCard } from './card.ts';
import { flame } from './crops/chili.ts';
import { boom } from './crops/pumpkin.ts';
import { slam } from './enemies/awakened-pumpkin.ts';
import { eaten } from './enemies/locust.ts';
import { pictureOf } from '../render/clips.ts';
import { CROP_CARDS, ENEMY_CARDS } from './index.ts';
import { PLAYER_ACTS } from './player.ts';

type EventKind = (typeof Ev)[keyof typeof Ev];

const fruit = (crop: number) => pictureOf(CROP_CARDS[crop as CropKind].pickup);

/** All of them but the death of an enemy, which is in its card. */
const EVENT_CARDS: Readonly<Record<Exclude<EventKind, typeof Ev.Kill>, EventCard>> = {
  [Ev.Hit]: {
    atOnce: false,
    show(fx, x, y, damage) {
      fx.number(x, y, damage);
      fx.puff(x, y - 5, 0xfff0c0, 3, 60);
    },
    sound: 'hit',
  },
  [Ev.Boom]: { atOnce: false, ...boom },
  [Ev.Flame]: { atOnce: true, ...flame },
  [Ev.Plant]: {
    atOnce: true,
    show: (fx, x, y) => fx.puff(x, y, 0x7b4e33, 6, 34, 60),
    sound: 'plant',
  },
  [Ev.Water]: {
    atOnce: true,
    show: (fx, x, y) => fx.puff(x, y - 6, 0x6fc7d1, 10, 40, 120),
    sound: 'water',
  },
  [Ev.Harvest]: {
    atOnce: true,
    show(fx, x, y, crop) {
      fx.puff(x, y - 6, 0x9ce070, 8, 55);
      fx.add(fruit(crop), x, y - 8, { vy: -38, life: 0.5, from: 1, to: 0.8 });
    },
    sound: 'harvest',
  },
  [Ev.Feed]: {
    atOnce: true,
    show(fx, x, y, crop) {
      fx.add(fruit(crop), MOUTH.x + 26, 0, { vx: 90, life: 0.4, from: 1, to: 0.4 });
      fx.puff(x + 20, y, 0xffe28a, 5, 40);
    },
    sound: 'feed',
  },
  [Ev.Awaken]: {
    atOnce: false,
    show(fx, x, y) {
      fx.jolt(4);
      fx.puff(x, y, 0x7b4e33, 16, 90, 90);
      fx.add('ring', x, y, { from: 0.1, to: 0.8, life: 0.4, tint: 0xff5040 });
    },
    sound: (crop) => CROP_CARDS[crop as CropKind].sounds.awaken,
  },
  [Ev.PlayerHurt]: {
    atOnce: false,
    show: (fx, x, y) => fx.puff(x, y - 6, 0xe5483f, 8, 70),
    sound: 'hurt',
  },
  [Ev.Down]: {
    atOnce: false,
    show: (fx, x, y) => fx.puff(x, y, 0xffffff, 14, 60),
    sound: 'down',
  },
  [Ev.Revive]: {
    atOnce: false,
    show: (fx, x, y) => fx.add('ring', x, y, { from: 0.1, to: 0.7, life: 0.4, tint: 0x9ce070 }),
    sound: 'revive',
  },
  [Ev.HeartHurt]: {
    atOnce: false,
    show(fx) {
      fx.jolt(3);
      fx.puff(0, -8, 0xe5483f, 8, 70);
    },
    sound: 'heart',
  },
  [Ev.Eaten]: { atOnce: false, ...eaten },
  [Ev.Slam]: { atOnce: false, ...slam },
  // The sky changes by itself.
  [Ev.Night]: { atOnce: false, show: null, clip: null, sound: 'night' },
  [Ev.Dawn]: { atOnce: false, show: null, clip: null, sound: 'dawn' },
  [Ev.Pickup]: {
    atOnce: false,
    show: (fx, x, y) => fx.puff(x, y - 4, 0xffe28a, 4, 30),
    sound: 'pickup',
  },
  // Those of the others. One's own do not wait for the server.
  [Ev.Dash]: { atOnce: false, ...PLAYER_ACTS.Dash },
  [Ev.Shoot]: { atOnce: false, ...PLAYER_ACTS.Fire },
};

/** `onlyKnown` (known.ts) leaves only events, enemies and crops that are here. */
export const cardOf = ({ type, a }: GameEvent): EventCard =>
  type === Ev.Kill ? ENEMY_CARDS[a as EnemyKind].death : EVENT_CARDS[type as keyof typeof EVENT_CARDS];
