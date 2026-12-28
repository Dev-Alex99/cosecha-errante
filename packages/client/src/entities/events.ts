import { Ev, MOUTH, type CropKind, type EnemyKind, type GameEvent } from '@ce/shared';
import type { Act, Ending } from './card.ts';
import { boom } from './crops/pumpkin.ts';
import { slam } from './enemies/awakened-pumpkin.ts';
import { CROP_CARDS, ENEMY_CARDS } from './index.ts';

type EventKind = (typeof Ev)[keyof typeof Ev];

/** The three that end a plant look different for each crop: its card says how. */
export const ENDINGS: Readonly<Partial<Record<EventKind, Ending>>> = {
  [Ev.Harvest]: 'harvested',
  [Ev.Eaten]: 'eaten',
  [Ev.Awaken]: 'awaken',
};
const fruit = (crop: number) => CROP_CARDS[crop as CropKind].pickup.lie.clip;

/** All of them but the blows an enemy takes and its death, which are in its card. */
const EVENT_CARDS: Readonly<Record<Exclude<EventKind, typeof Ev.Kill | typeof Ev.Hit>, Act>> = {
  [Ev.Boom]: boom,
  [Ev.Plant]: {
    show: null,
    clip: 'event.plant',
    sound: 'plant',
  },
  [Ev.Water]: {
    show: null,
    clip: 'event.water',
    sound: 'water',
  },
  [Ev.Harvest]: {
    show(fx, x, y, crop) {
      fx.add(fruit(crop), x, y - 8, { vy: -38, life: 0.5, from: 1, to: 0.8 });
    },
    sound: 'harvest',
  },
  [Ev.Feed]: {
    // Up in the air and into its mouth, which shuts on it.
    show: (fx, _x, _y, crop) => fx.add(fruit(crop), MOUTH.x + 26, -6, { vx: 290, vy: -90, g: 520, life: 0.43 }),
    clip: null,
    beast: 'eat',
    sound: 'feed',
  },
  [Ev.Awaken]: {
    show(fx, x, y) {
      fx.jolt(4);
      fx.add('ring', x, y, { from: 0.1, to: 0.8, life: 0.4, tint: 0xff5040 });
    },
    sound: (crop) => CROP_CARDS[crop as CropKind].sounds.awaken,
  },
  [Ev.PlayerHurt]: {
    show: null,
    clip: 'event.hurt',
    sound: 'hurt',
  },
  [Ev.Down]: {
    show: null,
    clip: 'event.down',
    sound: 'down',
  },
  [Ev.Revive]: {
    show: null,
    clip: 'event.revive',
    sound: 'revive',
  },
  [Ev.HeartHurt]: {
    show: (fx) => fx.jolt(3),
    clip: 'heart.hurt',
    beast: 'pain',
    sound: 'heart',
  },
  [Ev.Eaten]: {
    show: null,
    sound: 'eaten',
  },
  [Ev.Slam]: slam,
  // The sky changes by itself.
  [Ev.Night]: { show: null, clip: null, sound: 'night' },
  [Ev.Dawn]: { show: null, clip: null, sound: 'dawn' },
  [Ev.Pickup]: {
    show: null,
    clip: 'event.pickup',
    sound: 'pickup',
  },
};

/** For each event that ends a plant, its card with the clip of each crop. */
const ENDED: ReadonlyMap<number, Readonly<Record<number, Act>>> = new Map(
  Object.values(Ev).flatMap((type) => {
    const how = ENDINGS[type];
    if (!how) return [];
    const card = EVENT_CARDS[type as keyof typeof EVENT_CARDS];
    const each = Object.entries(CROP_CARDS).map(([crop, { endings }]) => [crop, { ...card, clip: endings[how] }]);
    return [[type, Object.fromEntries(each) as Record<number, Act>] as const];
  }),
);

/** `onlyKnown` (known.ts) leaves only events, enemies and crops that are here. */
export function cardOf({ type, a, target }: GameEvent): Act {
  if (type === Ev.Kill) return ENEMY_CARDS[a as EnemyKind].death;
  if (type === Ev.Hit) return ENEMY_CARDS[target as EnemyKind].struck;
  return ENDED.get(type)?.[a] ?? EVENT_CARDS[type as keyof typeof EVENT_CARDS];
}
