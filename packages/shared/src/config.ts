/**
 * The numbers of the game as a whole; those of a crop or an enemy are in its own file, under content/. Times are in
 * ticks, except where it says otherwise.
 */
import { Parasite, type BiomeId } from './content/ids.ts';

export const TICK_RATE = 30;
export const DT = 1 / TICK_RATE;
export const sec = (s: number): number => Math.round(s * TICK_RATE);

export const MAX_PLAYERS = 4;

/** El caparazón: elipse caminable centrada en (0,0). Unidades = píxeles lógicos. */
export const ARENA_RX = 300;
export const ARENA_RY = 172;
export const HEART_RADIUS = 15;
/**
 * Punto donde se alimenta a la bestia (junto a la cabeza). `r` goes first so that V8 does not give it the shape of the
 * points `{ x, y }`: that one expires as soon as one of them has decimals, and whoever read this was compiled for ever.
 */
export const MOUTH = { r: 34, x: 262, y: 0 } as const;

export const PLAYER = {
  speed: 96,
  radius: 5,
  hp: 100,
  dashSpeed: 270,
  dashTicks: 6,
  dashCooldown: 27,
  dashInvuln: 9,
  fireCooldown: 8,
  useCooldown: 15,
  interactCooldown: 6,
  interactRange: 22,
  hurtInvuln: 12,
  reviveTicks: sec(2.5),
  reviveRange: 24,
  /** Sin ayuda te levantas solo, pero la bestia lo paga. */
  selfReviveTicks: sec(9),
  selfReviveBeastCost: 20,
  dayRegenPerSec: 3,
} as const;

export const BEAST = {
  hp: 240,
  foodMax: 100,
  foodStart: 65,
  /** With 1, 2, 3 and 4 players who are there. More hands and more plots grow more, and they must not have food to spare. */
  foodPerSec: [2, 3.2, 4, 4.8],
  starvingHpPerSec: 2,
  /**
   * What a bite at the heart takes, for each difficulty and with 1, 2, 3 and 4 players. In the normal one a team shares
   * it out: each of them brings their own enemies, and the beast has the same life for all.
   */
  bittenByTeam: [
    [1, 0.5, 0.33, 0.25],
    [1, 1, 1, 1],
  ],
  /**
   * Over this it is content, until it has less than `contentUntil`: apart, so that food that goes up and down around one
   * number does not make it change its mind all the time. Meanwhile, what is growing does it this much faster.
   */
  content: 50,
  contentUntil: 45,
  contentGrowth: 1.04,
  /** Por encima de esto camina más rápido. */
  wellFed: 70,
  wellFedSpeed: 1.35,
  /** With haste it walks this much faster, also when it is well fed. More haste lasts longer, up to these ticks. */
  hasteSpeed: 1.25,
  hasteMax: sec(12),
  /** What it walks in each stretch of the journey, up to the pass. */
  journey: 300,
  /** Part of the life it has lost that it gets back when it goes down from a pass: whoever gets there worst needs it most. */
  rests: 2 / 3,
} as const;

/** A journey goes through one biome after another. Each stretch ends at a pass, with a last night of its own. */
export const STRETCHES = 3;

/**
 * The day between two stretches, which starts with the light of the pass and has no enemies. `arrives`: tick at which the
 * beast lies down beside the village, and people can go there. Nobody makes it longer: it ends at nightfall, or sooner. With
 * everybody ready there are `all` ticks left at most, and with more than half of them, `most`.
 */
export const STOP = { arrives: sec(10), all: sec(3), most: sec(12) } as const;
/** From how far of the door of a building something can be handed over. */
export const DOOR_REACH = 26;
/**
 * The village, on the back of an old beast: where people can walk, besides the shell, once the beast lies down beside it. The
 * way there goes under its head: from one point to the other, with that much to each side. Each end is wider, by so much
 * and in that length, so that whoever comes along an edge finds it.
 */
export const HILL = { x: 706, y: 22, rx: 216, ry: 174 } as const;
export const WAY = {
  from: { x: 270, y: 52 },
  to: { x: 510, y: 56 },
  side: 18,
  mouth: { wider: 24, long: 60 },
} as const;
/** The fountain in the middle of it. */
export const FOUNTAIN = { left: 692, right: 745, top: 38, bottom: 62 } as const;

/** Another biome for each stretch, drawn with the seed of the game. The first one is always the forest. */
export const DRAWN = 255;
/** Where a game goes through: the same biome from the first stretch to the last, or `DRAWN`. */
export type Route = BiomeId | typeof DRAWN;
/** That of the games people play. */
export const ROUTE: Route = DRAWN;

export const DAY_TICKS = sec(60);
export const NIGHT_TICKS = sec(45);
/**
 * The number for a team of that size, of a list that starts with the one for a single player. For two and a half, the
 * one halfway.
 */
export const forTeam = (numbers: readonly number[], players: number): number => {
  const at = Math.min(numbers.length, Math.max(1, players)) - 1;
  const [below, above] = [numbers[Math.floor(at)], numbers[Math.ceil(at)]];
  return below + (at % 1) * (above - below);
};

/**
 * `byTeam` multiplies the enemies of a night: for each difficulty, with 1, 2, 3 and 4 players. In the normal one, each
 * person gets the same enemies as somebody who plays alone, but only in the first stretch: see `byStretch`.
 */
export const NIGHT = {
  /** For each day since the stretch started, also the first one. */
  perDay: 19,
  /** Times all that, for each difficulty and in each stretch of the journey, with 1, 2, 3 and 4 players. */
  byStretch: [
    [
      [1, 1, 1, 1],
      [1, 1.4, 1.4, 1.4],
      [1.1, 2, 2, 2],
    ],
    [
      [1, 1, 1, 1],
      [1.25, 1.2, 1.3, 1.2],
      [1.55, 1.35, 1.5, 1.4],
    ],
  ],
  byTeam: [
    [0.4, 0.8, 1.2, 1.6],
    [1, 4.1, 4.7, 5.8],
  ],
  /**
   * Of the enemies that would come for those who played the day and are gone at night, in nests or not, the part that
   * comes anyway. With 0, one who hides at night helps the rest to win; with 1, whoever loses the connection sinks them.
   */
  forTheGone: 0.55,
};

/**
 * The last night, with the beast at the pass. Its nests are those of any night. What would come over the edge little by
 * little comes in assaults, and each one says from where before it comes. A team that clears the shell gets the next one at
 * once, and more after the last: whoever plays well has no rest, and whoever does not is not sunk by it.
 */
export const LAST_NIGHT = {
  /** With 1, 2, 3 and 4 players, for each difficulty: times what comes over the edge any other night like it. */
  planned: [
    [0.5, 0.5, 0.5, 0.5],
    [1, 1, 1, 1],
  ],
  /** The same for the first assault that was not planned. The second one is twice as big, the third, three times... */
  more: [
    [0.4, 0.6, 0.6, 0.6],
    [0.25, 0.25, 0.25, 0.25],
  ],
  /** Times both of those if a boss comes too, besides what it `takes`. */
  besideBoss: [
    [1, 1, 1, 1],
    [1, 1, 0.42, 0.42],
  ],
  /**
   * The life of a boss, for each difficulty and with 1, 2, 3 and 4 players: times what its file says for each enemy whose
   * place it takes. The enemies of the high one are so many that a shot hits several, and a boss is only one. Times
   * those of the night (`byTeam`) it has to grow with each player, so that nobody makes it harder by leaving.
   */
  toughness: [
    [1, 1, 0.95, 0.85],
    [1.5, 1, 1.7, 1.4],
  ],
  /**
   * How much harder a boss is in the third stretch than in the second, by difficulty and number of players: times its
   * life, and times as fast as it gets angrier once the night is over. The enemies of a night grow much more
   * (`byStretch`), but a shot kills several of them: with a life like that, it would be another boss, twice as long.
   * What decides a fight between those who fight well is the hurry. Alone in the normal one, nothing changes: whoever left
   * the Ember for the end would pay for it twice, because it is the one that burns the farm before the Queen comes.
   */
  later: [
    [1, 1.25, 1.6, 1.25],
    [1.15, 1.1, 1.15, 1.15],
  ],
  angrier: [
    [1, 2.2, 3, 2.8],
    [1, 1.4, 1.5, 1.8],
  ],
  /**
   * Of the life that a boss would have with as many players as there are beds for, the part that the beds of whoever left
   * still add. Each one can look after `tends` of them, in each difficulty, and more than those arm nobody: so it is who is
   * left alone that notices it, and one less in a team changes almost nothing.
   */
  leftBeds: 0.35,
  tends: [2, 1.3],
  /**
   * The same, for those who worked that day: hiding at nightfall must not be worth it. It forgets them little by little:
   * in these ticks, two thirds of whoever is not there.
   */
  justGone: 0.85,
  forgets: sec(8),
  /** Arriving late has a price: for each night of the stretch after this one, all that comes over the edge grows by `late` times. */
  expected: 3,
  late: 2.5,
  /**
   * `at`: tick at which the first enemy comes, if nobody has cleared the shell before. `part`: of all the planned.
   * `leads`: most of them are this one. `around`: it comes from everywhere, and not only from its `fronts`.
   */
  assaults: [
    { at: sec(5), part: 0.3, leads: Parasite.Locust, around: false },
    { at: sec(17), part: 0.3, leads: Parasite.Tick, around: false },
    { at: sec(29), part: 0.4, leads: Parasite.Tick, around: true },
  ],
  /** Of an assault, the part that is of the kind that leads it. The rest are those of any night. */
  led: 0.7,
  /** Places that each assault comes from at once, with 1, 2, 3 and 4 players. */
  fronts: [1, 2, 2, 2],
  /** The same when it comes from everywhere, and radians from the middle of each one to its sides. */
  around: 6,
  width: 0.45,
  /** The shell is clear with this many enemies or fewer for each player. */
  clear: 1,
  /** Ticks from the warning to the first one, and from the first to the last. */
  warns: sec(2.5),
  lasts: sec(4),
  /** No assault is announced after this tick. */
  until: sec(37),
  /** When it ends, the light goes over the shell from its head to its tail: ticks until it starts, and those it takes. */
  sunrise: { from: sec(1.3), lasts: sec(1.6) },
  /**
   * The one of the last stretch is false. Ticks from it until the Queen comes up in front of the sun, and the part of its life
   * that the boss before her has, for each difficulty and with 1, 2, 3 and 4 players: they are two in the same night. In that
   * light the beast gets back this part of the life it has lost.
   */
  returns: sec(3.8),
  relief: 0.5,
  /** What takes to ripen, from that same sunrise, the first plant of her forest: see `sprout`. */
  sprouts: sec(6),
  /** Ticks from one of them to the next if there is only one player: as many as somebody needs to harvest it. */
  follows: sec(2),
  beforeHer: [
    [0.5, 0.5, 0.5, 0.5],
    [0.6, 0.6, 0.6, 0.5],
  ],
};

/**
 * The part of a night that is on the shell since dawn, in nests: one for each player. Whoever breaks one by day fights
 * what was inside then; the others open by themselves at nightfall.
 */
export const NESTS = {
  share: 0.4,
  /** How far from the centre, as a part of the shell. */
  ring: 0.75,
  /** Ticks between one parasite and the next when it is broken by day. */
  every: 8,
  /** Those that open by themselves: ticks between two at most, and tick of the night at which nothing is left inside. */
  everyAtNight: sec(1.5),
  empty: sec(21),
} as const;

/** Which list of `NIGHT.byTeam` a game uses. */
export const Difficulty = { Normal: 0, Hard: 1 } as const;
export type Difficulty = (typeof Difficulty)[keyof typeof Difficulty];
export const isDifficulty = (n: unknown): n is Difficulty => Object.values<unknown>(Difficulty).includes(n);

/** Units that fit in the store, of all the crops together and for the whole team. */
export const BARN = 10;
/** With all that makes it bigger. `computeShell` is the only place that adds it up. */
export const BARN_MOST = 16;
/** Units that still fit in a store of that size, or what the ice leaves of it, if `stock` is what is under it. */
export function roomIn(stock: readonly number[], barn: number): number {
  let room = barn;
  for (const units of stock) room -= units;
  return Math.max(0, room);
}
/**
 * What stays on the ground until someone picks it up: what does not fit in the store and what the dead leave. `last`:
 * with less than that left, it is seen to be about to go. `heap`: what falls that near others of its crop joins them.
 * Joining moves it, and that costs: with 40, teams of four that share nothing out passed 5% fewer first stretches.
 * `most`: with so many heaps there, whatever falls joins one,
 * wherever it is, because a snapshot has to fit in a packet.
 */
export const PICKUP = { life: sec(25), last: sec(5), pull: 48, touch: 10, speed: 170, heap: 20, most: 60 } as const;

/**
 * What a boss leaves. `lands`: ticks from its death until it is on the floor, where it can be picked up, and `flies`, for
 * how many of them it has been in the air: it leaps out of the remains when the body has come down. `x`, `y`: how far from
 * them, in front so that they do not hide it.
 */
export const SPOILS = { lands: 63, flies: 12, x: 78, y: 36, slots: 16 } as const;

export const PEBBLE = { damage: 5, speed: 320, life: 20, radius: 3 } as const;

/** Una planta inquieta rinde el doble, o lo que diga una mejora de quien la arranca; matarla despierta, el triple. */
export const RESTLESS_MULT = 2;
export const AWAKENED_MULT = 3;
/** `leash`: with nobody this close, an awakened plant goes for the heart. `bite`: life each bite takes from it. */
export const AWAKENED = {
  leash: 120,
  bite: 10,
  /** With a boss this close, which eats its own, an awakened plant forgets everybody else and goes for it. */
  hunts: 200,
} as const;
/**
 * Each awakened plant that dies leaves one, for the whole team. With each of these amounts since the start, everybody
 * takes one upgrade more, out of `choices`. Nobody is offered more than `crafted` of those that the workshop makes: each
 * one is a mark of whoever has it, and a team shares them out.
 */
export const SAP = { opens: [2, 5, 9], choices: 3, crafted: 1 } as const;
/**
 * What the team chooses at each dawn, out of `choices`. `open`: ticks they have since then, unless all of them have
 * already said which one.
 */
export const BOON = { choices: 3, open: sec(25) } as const;
/** What grew with compost does it this much faster. */
export const COMPOST_GROWTH = 1.6;
/** The lanterns of the shell, from the mouth of the beast backwards, and how far from one it is still bright. */
export const LANTERNS: readonly { x: number; y: number }[] = [
  { x: 236, y: -30 },
  { x: 160, y: -34 },
  { x: 160, y: 104 },
  { x: 48, y: -104 },
  { x: 48, y: 104 },
  { x: -56, y: -104 },
  { x: -56, y: 104 },
  { x: -168, y: -36 },
  { x: -168, y: 40 },
];
export const LANTERN_REACH = 60;
/** How often a dead parasite leaves a crop. */
export const LOOT_CHANCE = 0.25;

/**
 * Beds of three, around the heart. Few enough that what to plant is a choice. The first four are always there, and the
 * rest open in this order: `PLOTS_OPEN`. The last one is there only with four players and `Boon.ExtraBed`.
 */
export const BED_PLOTS = 3;
export const PLOTS: readonly { x: number; y: number }[] = [
  [-112, -74],
  [104, -74],
  [-112, 74],
  [104, 74],
  [-4, -104],
  [-4, 104],
  [-172, 2],
  [168, 35],
].flatMap(([x, y]) => [-24, 0, 24].map((dx) => ({ x: x + dx, y })));
/** Plots there are once 1, 2, 3 or 4 players have been there at the same time. Whole beds, and those stay. */
export const PLOTS_OPEN: readonly number[] = [12, 15, 18, 21];

export const Stage = { Empty: 0, Dry: 1, Growing: 2, Ripe: 3, Restless: 4 } as const;

export const MAX_ENEMIES = 48;
