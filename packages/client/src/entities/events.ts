import { Crop, Ev, MOUTH, SPOILS, TICK_RATE, spoilAt, type CropKind, type EnemyKind, type GameEvent } from '@ce/shared';
import type { Act, Ending } from './card.ts';
import { toss } from './crops/common.ts';
import { weep } from './crops/onion.ts';
import { slam } from './enemies/awakened-pumpkin.ts';
import { BOOMS, CROP_CARDS, ENEMY_CARDS, SLAMS } from './index.ts';
import { spill } from './land.ts';
import { TOSS } from './toss.ts';
import { BUILT, relicGiven } from './village.ts';
import type { Flash } from '../render/lights.ts';

const BOUNTY_FLASH: Flash = { radius: 46, color: 0xffe28a, night: 0.8, halo: 0.2, up: 4, seconds: 0.4 };

/** Life of the beast from which a bite says how much: more than any but those of a boss when the night is long over. */
const SEEN = 11;
const SPOILS_FLASH: Flash = { radius: 150, color: 0xffe28a, night: 1, halo: 0.5, up: 10, seconds: 1.4 };
/** Pixels further than the usual pumpkin that only one with a wick gets. */
const WIDE = 15;
const WAKES: Flash = { radius: 130, color: 0xffb060, night: 1, halo: 0.6, up: 4, seconds: 0.5 };

type EventKind = (typeof Ev)[keyof typeof Ev];

/** The three that end a plant look different for each crop: its card says how. */
export const ENDINGS: Readonly<Partial<Record<EventKind, Ending>>> = {
  [Ev.Harvest]: 'harvested',
  [Ev.Eaten]: 'eaten',
  [Ev.Awaken]: 'awaken',
};
/** Those that a generous ration throws besides the usual one, which `given` throws: a bit before and after it. */
const EXTRA = [
  { back: 9, vy: -552 },
  { back: -7, vy: -494 },
];
/** Of the seasoning of what is thrown from afar: it does not go up from where it is given by hand. */
export const SPICE_THROWN: Pick<Act, 'clip'> = {
  clip: (crop) => (crop === Crop.Chili ? 'savour.chiliThrown' : 'savour.pumpkinThrown'),
};
const SPICED: Flash = { radius: 60, color: 0xffb0d0, night: 0.7, halo: 0.4, up: 6, seconds: 0.45 };
const fruit = (crop: number) => CROP_CARDS[crop as CropKind].pickup.lie.clip;

/** Each one leaps from the remains of a boss to where it is drawn on the floor, `feet` under its place, right after. */
const LEAP = { seconds: SPOILS.flies / TICK_RATE, from: 18, feet: 3, g: 900 };
const SPOILED: readonly Act[] = Array.from({ length: SPOILS.slots }, (_, slot) => ({
  show(fx, x, y, crop) {
    const { seconds, from, feet, g } = LEAP,
      to = spoilAt({ x, y }, slot);
    const vy = (to.y + feet - y + from) / seconds - (g * seconds) / 2;
    fx.add(fruit(crop), x, y - from, { vx: (to.x - x) / seconds, vy, g, life: seconds, whole: true });
    if (slot === 0) fx.flash(x, y, SPOILS_FLASH);
  },
  clip: slot === 0 ? 'bounty.bloom' : null,
  sound: slot === 0 ? 'bounty' : 'silent',
}));

/** All of them but the blows an enemy takes, its death and what the beast eats, which are in the card of each one. */
const EVENT_CARDS: Readonly<
  Record<Exclude<EventKind, typeof Ev.Kill | typeof Ev.Hit | typeof Ev.Dull | typeof Ev.Feed>, Act>
> = {
  [Ev.Boom]: BOOMS.usual,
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
  [Ev.Spill]: spill,
  [Ev.Weep]: weep,
  [Ev.Harvest]: {
    show(fx, x, y, crop) {
      fx.add(fruit(crop), x, y - 8, { vy: -38, life: 0.5, from: 1, to: 0.8 });
    },
    sound: 'harvest',
  },
  [Ev.Awaken]: {
    show(fx, x, y) {
      fx.jolt(3);
      fx.sudden(x, y, WAKES);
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
    show(fx, x, y, damage) {
      fx.jolt(3 + damage / 12);
      if (damage >= SEEN) fx.number(x, y - 20, damage);
    },
    clip: 'heart.hurt',
    beast: 'pain',
    sound: 'heart',
  },
  [Ev.Eaten]: {
    show: null,
    sound: 'eaten',
  },
  [Ev.Slam]: slam,
  // Those who climb are along the edge (`climbers`), and where they come from is also said (`assaultText`).
  [Ev.Assault]: { show: (fx) => fx.jolt(1.5), clip: null, sound: 'assault' },
  // The sky changes by itself.
  [Ev.Night]: { show: null, clip: null, sound: 'night' },
  [Ev.Dawn]: { show: null, clip: null, sound: 'dawn' },
  [Ev.Pickup]: {
    show: null,
    clip: 'event.pickup',
    sound: 'pickup',
  },
  // With the harvest, whose fruit goes up: these go to its sides, and there are three.
  [Ev.Bounty]: {
    show(fx, x, y, crop) {
      for (const side of [-1, 1]) fx.add(fruit(crop), x, y - 8, { vx: side * 62, vy: -54, g: 110, life: 0.62 });
      fx.flash(x, y, BOUNTY_FLASH);
    },
    clip: 'bounty.bloom',
    sound: 'bounty',
  },
  // With what the beast eats: its mouth shuts on all of it at once.
  [Ev.Feast]: {
    show(fx, _x, _y, crop) {
      for (const how of EXTRA) toss(fx, fruit(crop), how);
    },
    clip: 'feast.bite',
    sound: 'feast',
  },
  // With what the beast eats, all of its colour: it goes up with it and comes out when its mouth shuts. It loves it.
  [Ev.Spice]: {
    show: (fx) => fx.flash(MOUTH.x + 90, MOUTH.y - 10, SPICED),
    clip: (crop) => (crop === Crop.Chili ? 'savour.chili' : 'savour.pumpkin'),
    beast: 'pleased',
    savours: true,
    sound: 'spice',
  },
  // With the harvests, which already say what comes out: some straw where the barrow stands, and its wheel.
  [Ev.Haul]: {
    show: (fx, x, y) => fx.puff(x, y + 4, 0xe8dcc0, 5, 26),
    clip: null,
    sound: 'barrow',
  },
  // From the hand of whoever stands at the door to what is behind it.
  [Ev.Give]: {
    show(fx, x, y, crop) {
      fx.add(fruit(crop), x, y - 6, { vy: -96, g: 190, life: 0.6, from: 1, to: 0.7 });
    },
    clip: null,
    sound: 'give',
  },
  // The first one brings the light and the melody of all of them. Where each one goes, `cardOf` says.
  [Ev.Spoils]: SPOILED[0],
  // From where whoever throws it is: its event only says where it goes.
  [Ev.Toss]: TOSS,
  [Ev.Relic]: relicGiven,
  [Ev.Built]: BUILT,
};

/** For each event that ends a plant, its card with the clip of each crop. */
const ENDED: ReadonlyMap<number, Readonly<Record<number, Act>>> = new Map(
  Object.values(Ev).flatMap((type) => {
    const how = ENDINGS[type];
    if (!how) return [];
    const card = EVENT_CARDS[type as keyof typeof EVENT_CARDS];
    const each = Object.entries(CROP_CARDS).map(([crop, { endings, waking }]) => [
      crop,
      { ...card, clip: endings[how], ...(how === 'awaken' && { ring: waking.ring }) },
    ]);
    return [[type, Object.fromEntries(each) as Record<number, Act>] as const];
  }),
);

/** Most of the blow has gone nowhere: without colour, and as whoever knocks on something hollow. */
const dull: Act = { show: (fx, x, y, damage) => fx.number(x, y, damage, 0x8d95a5), clip: null, sound: 'hollow' };

/** `onlyKnown` (known.ts) leaves only events, enemies and crops that are here. */
export function cardOf({ type, a, target }: GameEvent): Act {
  if (type === Ev.Kill) return ENEMY_CARDS[a as EnemyKind].death;
  if (type === Ev.Hit) return ENEMY_CARDS[target as EnemyKind].struck;
  if (type === Ev.Dull) return dull;
  // Of whom: 0 is a pumpkin; 1, the Queen, 2, the White Hunger, and 3, an onion. That of the Rescoldo says how far it gets.
  if (type === Ev.Slam) return SLAMS[a] ?? slam;
  if (type === Ev.Spoils) return SPOILED[target] ?? SPOILED[0];
  if (type === Ev.Boom && a > WIDE) return BOOMS.wick;
  if (type === Ev.Feed) return CROP_CARDS[a as CropKind].given;
  return ENDED.get(type)?.[a] ?? EVENT_CARDS[type as keyof typeof EVENT_CARDS];
}
