import { ARENA_RX, BARN, BEAST, BED_PLOTS, MOUTH, PLOTS, Stage, sec } from './config.ts';
import { CROPS, Crop, EnemyKind, Guest, Upgrade, type GuestId } from './content/index.ts';
import { fallNight, fillStore, place, startWithBeds, type Scenario } from './scenario-parts.ts';
import { storeOf } from './seeds.ts';
import type { World } from './world.ts';

// Those who stay at the inn, doing what only they do.

const goAs = (w: World, ...guests: GuestId[]): void => guests.forEach((guest, id) => w.setGuest(id, guest));
/** All of it about to wake up, and there is no room for any of it. */
function cannotWait(w: World): void {
  w.plots.forEach((plot, i) => {
    const crop = w.seeds[i % w.seeds.length];
    Object.assign(plot, { stage: Stage.Restless, crop, t: CROPS[crop].restless - sec(5) });
  });
  w.stock[Crop.Corn] = BARN;
}
/** In front of the middle of that bed, where its plants cover nobody. */
function besideOf(bed: number): { x: number; y: number } {
  const { x, y } = PLOTS[bed * BED_PLOTS + 1];
  return { x, y: y + 24 };
}
/** Far from the first bed: whoever sings there has a while. */
function comeFromTheRight(w: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) w.spawnEnemy(EnemyKind.Tick, ARENA_RX - 40 - i * 34, 60 + i * 26);
}
const AFAR = { x: MOUTH.x - 50, y: MOUTH.y + 92 };

export const INN_SCENARIOS = {
  /** Everything is about to wake up and the store is full. Whoever sings holds the bed around them, and only that one. */
  canto: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      goAs(w, Guest.Singer);
      w.start();
      Object.assign(w, { enemies: [], clock: sec(20) });
      cannotWait(w);
      place(w, 0, besideOf(0).x, besideOf(0).y);
    },
  },

  /** The same at night, with four: one sings and the rest fight around. */
  'canto-4': {
    seed: 7,
    players: 4,
    setUp: (w) => {
      goAs(w, Guest.Singer, Guest.Usual, Guest.Muleteer);
      startWithBeds(w);
      fallNight(w, 2, sec(10));
      cannotWait(w);
      place(w, 0, besideOf(0).x, besideOf(0).y);
      place(w, 1, besideOf(0).x + 90, besideOf(0).y + 30);
      place(w, 2, AFAR.x, AFAR.y);
      comeFromTheRight(w, 6);
    },
  },

  /** As far of the mouth as food can be thrown, with some of each and a beast that has room for it. */
  arriero: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      goAs(w, Guest.Muleteer);
      w.start();
      Object.assign(w, { enemies: [], clock: sec(20), food: 30, content: false });
      fillStore(w);
      place(w, 0, AFAR.x, AFAR.y);
    },
  },

  /** The same with a beast that is full: what is thrown at once is lost, and a second later it fits. */
  'arriero-harta': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      goAs(w, Guest.Muleteer);
      w.start();
      Object.assign(w, { enemies: [], clock: sec(20), food: 98.9, beastHp: BEAST.hp, stock: storeOf(20, 1, 3) });
      place(w, 0, AFAR.x, AFAR.y);
    },
  },

  /** The same in the middle of a fight, which is where it matters. */
  'arriero-noche': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      goAs(w, Guest.Muleteer);
      w.start();
      fallNight(w, 2, sec(10));
      Object.assign(w, { food: 30, content: false });
      fillStore(w);
      place(w, 0, AFAR.x, AFAR.y);
      comeFromTheRight(w, 4);
    },
  },

  /** The same with what the workshop seasons: it is tasted when it gets to its mouth, and not before. */
  'arriero-sazon': {
    seed: 7,
    players: 1,
    setUp: (w) => {
      goAs(w, Guest.Muleteer);
      w.start();
      Object.assign(w, { enemies: [], clock: sec(20), food: 30, beastHp: 60, content: false });
      fillStore(w);
      w.players.get(0)!.upgrades = [Upgrade.Seasoning];
      place(w, 0, AFAR.x, AFAR.y);
    },
  },

  /** Three plants that have woken up on the other side of the heart, and ticks between them and whoever calls them. */
  cabrero: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      goAs(w, Guest.Goatherd);
      startWithBeds(w);
      fallNight(w, 2, sec(10));
      place(w, 0, 150, 70);
      for (const [i, kind] of [EnemyKind.Corn, EnemyKind.Chili, EnemyKind.Pumpkin].entries())
        w.spawnEnemy(kind, -40 - i * 16, 60 + i * 26);
      for (const i of [0, 1, 2]) w.spawnEnemy(EnemyKind.Tick, 60, 50 + i * 26);
    },
  },

  /** The same at night with a full team: they go past the others, who are closer, for whoever calls them. */
  'cabrero-4': {
    seed: 7,
    players: 4,
    setUp: (w) => {
      goAs(w, Guest.Goatherd, Guest.Usual, Guest.Singer, Guest.Glutton);
      startWithBeds(w);
      fallNight(w, 2, sec(10));
      // Two of them hear the bell from the start, and the others once they are closer.
      place(w, 0, 180, 60);
      place(w, 1, -40, 30);
      place(w, 2, 0, 90);
      place(w, 3, 40, -70);
      // Only with pebbles, so that they last.
      w.stock.fill(0);
      for (const [i, kind] of [EnemyKind.Pumpkin, EnemyKind.Corn, EnemyKind.Pumpkin, EnemyKind.Chili].entries())
        w.spawnEnemy(kind, -50 - i * 8, 10 + i * 28);
    },
  },

  /** Hurt, far from everything, and with a bit of each crop: one key, and what each of them does to her. */
  golosa: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      goAs(w, Guest.Glutton);
      startWithBeds(w);
      Object.assign(w, { enemies: [], clock: sec(20) });
      fillStore(w);
      w.players.get(0)!.hp = 40;
      place(w, 0, AFAR.x, AFAR.y);
    },
  },
} as const satisfies Record<string, Scenario>;
