import {
  Biome,
  Btn,
  Building,
  Crop,
  DAY_TICKS,
  Difficulty,
  EnemyKind,
  Guest,
  Leg,
  RecordedHost,
  Phase,
  RUINS,
  Stage,
  TICK_RATE,
  choreAt,
  decodeInput,
  encodeInput,
  isAtMouth,
  nearestPlot,
  sec,
  type Player,
  type PlayerInput,
  type Recording,
  type Seeds,
  type Village,
  type World,
} from '../src/index.ts';
import { roadsOf } from '../src/systems/stretches.ts';
import { botInput } from './bot.ts';
import { seeded } from './random.ts';

/**
 * How the bots of a game play:
 * - `team`: as people do. With an even seed, one leaves halfway and comes back late. With a multiple of 3 they do not
 *   farm after the first day, so the crops wake up; with a multiple of 5 the first one stands still at night.
 * - `hungry`: nobody feeds the beast.
 * - `crowd`: they let the wasps and the locusts live, so enemies pile up, in the high difficulty. With an even seed they
 *   never harvest nor fight the awakened plants; with an odd one, they do not harvest while there are many enemies.
 * - `chaos`: each one changes every few seconds between playing well, moving at random, standing still and pressing
 *   everything, with crops that do not exist. They come and go, and some take a while to send anything.
 * - `away`: like `team`, but they lose the connection: one of them, then all at once, and whoever falls. Whoever is hurt
 *   leaves for good, and someone else takes that body.
 * - `guests`: like `team`, and each one goes as somebody of the inn. Who sings stops from time to time, and who throws the
 *   food does it as soon as they can.
 */
export type Style = 'team' | 'hungry' | 'crowd' | 'chaos' | 'away' | 'guests';

export interface GameSetup {
  players: number;
  seed: number;
  style: Style;
  /** Plays the game after a restart: nobody defends the one before, and the clock goes on from there. */
  restarted: boolean;
  /** The crops they carry, if not the usual ones. */
  seeds?: Seeds;
}

/** One game for each seed, from 1, and each number of players. */
const games = (style: Style, seeds: number, players = [1, 2, 3, 4], restarted = false): GameSetup[] =>
  Array.from({ length: seeds }, (_, i) => players.map((n) => ({ style, players: n, seed: i + 1, restarted }))).flat();

/** Those players and seeds, in which something happens that hardly ever does, go last: see `GAMES`. */
const rareLast = (all: GameSetup[], ...rare: string[]): GameSetup[] => {
  const rank = ({ players, seed }: GameSetup): number => rare.indexOf(`${players} ${seed}`);
  return all.toSorted((a, b) => rank(a) - rank(b));
};

/**
 * The games `pnpm repetir --contra` compares versions with. situations.test.ts says what they must reach, and plays those
 * of each style from the end until nothing is missing: a game chosen for something that hardly ever happens goes after the
 * others of its style, here or with `rareLast`. In front of them, it makes that test play nearly all of them in the CI.
 */
export const GAMES: readonly GameSetup[] = [
  ...games('hungry', 1),
  ...games('chaos', 1, [1, 2, 3, 4], true),
  ...games('crowd', 8, [3, 4]),
  // The first one where a plant wakes up over the limit of enemies.
  { style: 'crowd', players: 4, seed: 23, restarted: false },
  // The Queen loses her gown.
  ...rareLast(games('chaos', 5), '3 1'),
  // Somebody gives what they have seasoned, and the gown of the Queen is torn by whoever has something of the workshop.
  { style: 'chaos', players: 3, seed: 55, restarted: false },
  { style: 'chaos', players: 3, seed: 16, restarted: false },
  // She mends it, and then she eats.
  ...rareLast(games('team', 2), '2 2', '3 1'),
  // The White Hunger strikes with its claws.
  ...rareLast(games('away', 3), '2 2'),
  // The first one where someone takes the body of who left while down.
  { style: 'away', players: 3, seed: 5, restarted: false },
  ...games('guests', 1, [2]),
  // The first one with the four of the inn where food is thrown in earnest.
  { style: 'guests', players: 4, seed: 4, restarted: false },
  // The Queen gets to bite the heart.
  { style: 'team', players: 1, seed: 9, restarted: false },
  // She runs into somebody.
  { style: 'team', players: 1, seed: 6, restarted: false },
  // The White Hunger comes out of its storm to strike whoever is near.
  { style: 'team', players: 2, seed: 7, restarted: false },
  // With onions: whoever uses them, those that wake up and the upgrade that only they have.
  { style: 'crowd', players: 4, seed: 2, restarted: false, seeds: [Crop.Corn, Crop.Onion, Crop.Pumpkin] },
  { style: 'team', players: 3, seed: 1, restarted: false, seeds: [Crop.Corn, Crop.Chili, Crop.Onion] },
  // Somebody stops the Queen while she mends her gown.
  { style: 'away', players: 2, seed: 20, restarted: false },
];

const BEFORE: Village = {
  ...RUINS,
  relics: [Biome.Volcano],
  works: { [Building.Granary]: { level: 1, given: [4], relic: false } },
};
const DONE = { level: 1, given: [], relic: false } as const;
/** Nothing changes until the first village, but there they say where to go. What they hand over does not go to the inn. */
const SEEN: Village = { ...RUINS, works: { [Building.Lookout]: DONE, [Building.Inn]: DONE } };
/** What the workshop makes is among what the sap offers. */
const FORGED: Village = { ...RUINS, works: { [Building.Workshop]: { ...DONE, level: 2 } } };

/** There is somebody to go as. */
const INN: Village = { ...RUINS, works: { [Building.Inn]: { ...DONE, level: 2 } } };

/** Ticks of play in the lobby, before the start. */
const LOBBY = sec(2);
/** Ticks of play after the end: the players still move and shoot, and whoever was down gets up. */
const AFTER = sec(10);

type Bot = (w: World, p: Player, seq: number) => PlayerInput | null;

const still = (input: PlayerInput): PlayerInput => ({ ...input, mx: 0, my: 0, buttons: 0 });

function teamBot(seed: number): Bot {
  const lazy = seed % 3 === 0,
    frozen = seed % 5 === 0;
  return (w, p, seq) => {
    if ((seq * 7 + p.id) % 11 === 0) return null;
    const input = botInput(w, p, seq, 22);
    return (lazy && w.day > 1 && w.enemies.length === 0) || (frozen && w.night && p.id === 0) ? still(input) : input;
  };
}

/** Seconds that whoever sings stands still, out of each so many. */
const SINGS = { for: sec(7), every: sec(25) };
/** And for how many whoever throws the food holds the key, which goes on after it can do something again. */
const THROWS = { for: sec(0.4), every: sec(0.8) };
/** Between two tries of the glutton, each one with another crop. */
const EATS = sec(5);
/** With two, the last ones. */
const GO_AS = [Guest.Singer, Guest.Muleteer, Guest.Goatherd, Guest.Glutton];
function guestBot(seed: number): Bot {
  const plays = teamBot(seed);
  return (w, p, seq) => {
    const input = plays(w, p, seq);
    if (!input) return null;
    if (p.guest === Guest.Singer && seq % SINGS.every < SINGS.for) return still(input);
    const { x, y } = p.mover,
      held = { ...input, buttons: input.buttons & ~Btn.Interact };
    if (p.guest === Guest.Glutton && seq % EATS < THROWS.for && choreAt(w, w.village, x, y, p.crop) === null)
      return { ...held, crop: w.seeds[Math.floor(seq / EATS) % w.seeds.length], buttons: held.buttons | Btn.Interact };
    const throws = choreAt(w, w.village, x, y, w.seeds[0], w.statsOf(p.id))?.afar;
    if (!throws) return input;
    // Each one asks for a press of its own. Held, it throws nothing else.
    const press = seq % THROWS.every < THROWS.for ? Btn.Interact : 0;
    return { ...input, crop: w.seeds[0], buttons: (input.buttons & ~Btn.Interact) | press };
  };
}

const hungryBot: Bot = (w, p, seq) => {
  const input = botInput(w, p, seq, 22);
  const { x, y } = p.mover;
  return isAtMouth(x, y) ? { ...input, buttons: input.buttons & ~Btn.Interact } : input;
};

const crowdBot =
  (seed: number): Bot =>
  (w, p, seq) => {
    const targets = w.enemies.filter(
      (e) => e.kind === EnemyKind.Tick || (seed % 2 === 1 && w.defOf(e).family === 'awakened'),
    );
    const input = botInput(Object.create(w, { enemies: { value: targets } }) as World, p, seq, 22);
    const plot = w.plots[nearestPlot(w.plots, p.mover.x, p.mover.y)];
    const harvest = seed % 2 === 1 && w.enemies.length < 20;
    return plot?.stage >= Stage.Ripe && !harvest ? { ...input, buttons: input.buttons & ~Btn.Interact } : input;
  };

function chaosBot(random: () => number): Bot {
  const moods = new Map<Player, { until: number; mood: number; mx: number; my: number; crop: number }>();
  const axis = (): number => Math.floor(random() * 3 - 1) * 90;
  return (w, p, seq) => {
    let now = moods.get(p);
    // The first mood of whoever comes in is sometimes silence.
    if (!now || w.tick >= now.until) {
      const crop = random() < 0.1 ? 200 : Math.floor(random() * 4);
      now = { until: w.tick + sec(1 + random() * 4), mood: random(), mx: axis(), my: axis(), crop };
      moods.set(p, now);
    }
    const { mood, mx, my, crop } = now;
    if (mood < 0.1) return null;
    const input = botInput(w, p, seq, 22);
    if (mood < 0.6) return input;
    if (mood < 0.75) return still(input);
    return { ...input, mx, my, crop, buttons: mood < 0.85 ? input.buttons : Math.floor(random() * 16) };
  };
}

function makeBot(style: Style, seed: number, random: () => number): Bot {
  if (style === 'team' || style === 'away') return teamBot(seed);
  if (style === 'guests') return guestBot(seed);
  if (style === 'chaos') return chaosBot(random);
  return style === 'hungry' ? hungryBot : crowdBot(seed);
}

/** Steps between one thing that happens to the players of `away` and the next, and how long it lasts. */
const AWAY_EVERY = sec(20);
const AWAY_FOR = sec(4);

/** Steps between two moments at which whoever has a choice waiting takes one. */
const CHOOSE_EVERY = sec(40);

/** Each one at their own time and late, so that sometimes two wait: whoever comes in halfway catches up like this too. */
function chooseUpgrades(host: RecordedHost, seq: number): void {
  for (const { id, offer, absent } of host.world.players.values())
    if (!absent && offer.length > 0 && (seq + id * sec(7)) % CHOOSE_EVERY === 0)
      host.command(id, { t: 'upgrade', upgrade: offer[(seq + id) % offer.length] });
}

/**
 * What each one says at dawn, a while after it and one after another. They do not always agree. In `chaos` they never do, and
 * the last one says nothing: then the time runs out.
 */
function chooseBoon(host: RecordedHost, style: Style): void {
  const { choice, clock, day, players } = host.world;
  const team = [...players.values()].filter((p) => !p.absent);
  team.forEach(({ id }, i) => {
    const silent = style === 'chaos' && i > 0 && i === team.length - 1;
    if (choice.length > 0 && clock === sec(3 + i) && !silent)
      host.command(id, { t: 'boon', boon: choice[(day + (style === 'chaos' ? i : i >> 1)) % choice.length] });
  });
}

/**
 * Where each one wants to go from the village, one after another, and the first one twice, because they change their mind.
 * Some teams agree on what the seed does not say, and in others there are as many for each place.
 */
function chooseRoad(host: RecordedHost, seed: number): void {
  const { clock, players } = host.world,
    roads = roadsOf(host.world);
  if (roads.length === 0) return;
  const team = [...players.values()].filter((p) => !p.absent);
  team.forEach(({ id }, i) => {
    if (clock === sec(9 + i)) host.command(id, { t: 'road', road: roads[seed % 2 === 0 ? i % 2 : 1] });
  });
  if (clock === sec(20)) host.command(team[0].id, { t: 'road', road: roads[(seed + 1) % 2] });
}

/**
 * At the village, most of them say that they are ready halfway through the day, and the rest some seconds later. In `chaos`
 * and in `crowd` nobody does, and they stay until nightfall.
 */
function goOn(host: RecordedHost, style: Style): void {
  const { leg, clock, players } = host.world;
  if (leg !== Leg.Village || style === 'chaos' || style === 'crowd') return;
  const team = [...players.values()].filter((p) => !p.absent && !p.ready);
  const says = clock === sec(35) ? team.slice(0, players.size - 1) : clock > DAY_TICKS - sec(8) ? team : [];
  for (const { id } of says) host.command(id, { t: 'ready', ready: true });
}

/** Counts steps and not ticks: with everybody absent, the clock of the game stands still. */
function comeAndGo(host: RecordedHost, seq: number): void {
  const players = [...host.world.players.values()];
  const since = seq % AWAY_EVERY,
    turn = Math.floor(seq / AWAY_EVERY) % 3;
  if (since === AWAY_FOR) {
    for (const p of players) host.setAbsent(p.id, false);
    if (turn === 2) host.join();
  }
  if (host.world.phase !== Phase.Playing) return;
  // Falls are rare, so no turn has to coincide with one.
  for (const p of players) if (p.downed && p.downT === sec(1)) host.setAbsent(p.id, true);
  if (since !== 0) return;
  const [weakest] = players.toSorted((a, b) => a.hp - b.hp);
  if (turn === 0) host.setAbsent(weakest.id, true);
  if (turn === 1) for (const p of players) host.setAbsent(p.id, true);
  if (turn === 2 && players.length > 1) host.leave(weakest.id);
}

/**
 * `each` runs after every tick of the game, before the host sends the events and clears them, and `begins`, once, before
 * the first one.
 */
export function recordGame(
  { players, seed, style, restarted, seeds }: GameSetup,
  each: (w: World) => void = () => {},
  begins: (w: World) => void = () => {},
): Recording {
  const host = new RecordedHost(2, () => seed);
  for (let i = 0; i < players; i++) host.join();
  if (style === 'team' || style === 'away') host.world.setVillage(SEEN);
  if (style === 'chaos') host.world.setVillage(FORGED);
  if (style === 'guests') {
    host.world.setVillage(INN);
    for (let i = 0; i < players; i++) host.command(i, { t: 'guest', guest: GO_AS[(i + 4 - players) % GO_AS.length] });
  }
  if (style === 'crowd') host.command(0, { t: 'difficulty', difficulty: Difficulty.Hard });
  if (restarted) {
    host.command(0, { t: 'start' });
    while (host.world.phase === Phase.Playing) host.step();
    // As if they had been at the village before.
    host.world.village = BEFORE;
    host.command(0, { t: 'restart' });
  }
  // Nobody can ask for the onion yet.
  if (seeds) host.world.setSeeds(seeds);
  const w = host.world,
    first = w.tick;
  begins(w);
  const step = w.step.bind(w);
  w.step = () => {
    step();
    each(w);
  };

  const random = seeded(seed * 4 + players);
  const bot = makeBot(style, seed, random);
  const churn = style === 'team' && seed % 2 === 0;
  let left = AFTER;
  for (let seq = 1; left > 0 && w.tick < first + TICK_RATE * 3600; seq++) {
    const now = w.tick - first;
    if (now === LOBBY) host.command(0, { t: 'start' });
    if (churn && now === sec(100) && players > 1) host.leave(1);
    if (churn && now === sec(130)) host.join();
    if (style === 'chaos' && random() < 1 / sec(20)) {
      const seats = [...w.players.keys()];
      if (seats.length > 1 && random() < 0.5) host.leave(seats[Math.floor(random() * seats.length)]);
      else host.join();
    }
    if (style === 'away') comeAndGo(host, seq);
    chooseUpgrades(host, seq);
    chooseBoon(host, style);
    chooseRoad(host, seed);
    goOn(host, style);
    for (const p of w.players.values()) {
      if (p.absent) continue;
      const input = bot(w, p, seq);
      // As the network delivers it.
      if (input) host.input(p.id, decodeInput(encodeInput(input))!);
    }
    host.step();
    if (w.phase > Phase.Playing) left--;
  }
  return host.recording!;
}
