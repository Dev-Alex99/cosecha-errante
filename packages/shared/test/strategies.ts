import {
  Biome,
  Boon,
  Crop,
  type Seeds,
  type BiomeId,
  type BoonId,
  type CropKind,
  type UpgradeDef,
} from '../src/index.ts';

/** What a team does with the two decisions of the game, and what it leaves undone. */
export interface Policy {
  /** What it plants, in turns, or what is `missing` in the store. Empty: it ignores the farm. */
  plants: readonly CropKind[] | 'missing';
  /** Of those it carries, one that it never has: what the other two are worth on their own. */
  shuns: CropKind | null;
  /** When it harvests. `adapt` waits for the restless plant only while nothing is missing and there is time. */
  harvest: 'adapt' | 'ripe' | 'restless' | 'awaken';
  /** When it shoots a crop: if the enemies in reach are worth it and the beast can spare the food, or at anything. */
  shoot: 'worth' | 'always' | 'never';
  /** Starts feeding the beast below the first number and stops at the second. */
  feed: readonly [from: number, to: number] | null;
  /** The same while the beast waits at the pass, where it no longer walks. */
  rests: readonly [from: number, to: number];
  /** In the last night, leaves the last ones of an assault alive, so that the next one does not come sooner. */
  spares: boolean;
  /** Fights the boss of the last night. If not, it lets it eat and bite, and looks after the rest. */
  hunts: boolean;
  /** Breaks the nests that the Queen lays, if there is something to do it with. */
  broods: boolean;
  /** Gets out of the way of her charges. */
  sidesteps: boolean;
  /** The same as `hunts` for that of the volcano. */
  quenches: boolean;
  /** The same for that of the ice, and melts what it freezes. */
  melts: boolean;
  /** Shoots while there is a boss. If not, from when it comes the team only looks after the farm and the beast. */
  fights: boolean;
  /** Shoots chilli. If not, it is only food. */
  flames: boolean;
  /** In the last night it leaves every plant where it is. */
  leaves: boolean;
  /**
   * What it gives it. `adapt`: pumpkin if it is hurt, chilli to spare if with it the beast may arrive before the next night,
   * and otherwise whatever abounds of the rest. Or all the chilli, which is then not a weapon, as soon as there is any;
   * nothing but corn; or `mild`, never chilli. `onion`: an onion as soon as anything is dry, and otherwise as `adapt`.
   * `dusk`: the same, but all of them right before nightfall. `sobs`: one after another all night, so that it is never hungry.
   * `thorns`: a turnip as soon as it loses its thorns, all night.
   */
  gives: 'adapt' | 'chili' | 'corn' | 'mild' | 'onion' | 'dusk' | 'sobs' | 'thorns';
  /** Waters by hand. If not, only the beast does, when it cries. */
  waters: boolean;
  /** Throws an onion at the boss as soon as it stops crying, whatever it is worth. */
  drowns: boolean;
  /** Throws a turnip at the boss whenever it may find it, whatever it is worth. */
  lures: boolean;
  /** Steps back from enemies and dodges the blows it sees coming, not always in time. If not, it goes for them. */
  careful: boolean;
  /** When it breaks nests by day: with nothing else to do and enough food and weapons, as soon as it can, or never. */
  nests: 'spare' | 'always' | 'never';
  /** Which upgrade each one takes: the one that the moment asks for, always of the same family, or none at all. */
  upgrades: 'adapt' | UpgradeDef['family'] | 'never';
  /** What the workshop makes: as any other, whenever it is on offer, or never. */
  crafts: 'adapt' | 'always' | 'never';
  /** What it chooses for the shell at dawn: what the moment asks for, or always the same one if it is there. */
  boon: 'adapt' | BoonId;
  /**
   * What it hands over in the village: what the beast and the next stretch will not miss, whatever it can before anything
   * else, or not even the relic.
   */
  village: 'spare' | 'all' | 'never';
  /** Where it wants to go from there, if the lookout lets them say: what suits what they have, or always the same place. */
  road: 'adapt' | BiomeId;
  /** Goes on as soon as the beast has lain down beside it. */
  hurries: boolean;
  /** After planting, the whole team goes there until the beast gets up: what is ripe waits for them. */
  lingers: boolean;
}

export interface Strategy extends Partial<Policy> {
  /** The crops it sets sail with, if they are not the usual ones. */
  seeds?: Seeds;
  /**
   * Played by `botInput`, the bot that does not coordinate, instead of by a policy. They share the work without talking, or
   * all of them do the `same`.
   */
  uncoordinated?: 'shares' | 'same';
  /**
   * Who loses the connection: `all` of them for 20 s, in the second night, or the `last` one from the first night on,
   * in teams of two or more. With `nights`, that one hides: it goes away at every nightfall and is back at dawn.
   * With `end`, all but the first one leave for good as soon as the last fight of the journey begins.
   * With `boss`, those same ones leave right before each boss comes, and are back when it has been there for a while.
   * With `blinks`, all but the first hide only while the day turns into night or the night into day.
   */
  away?: 'all' | 'last' | 'nights' | 'blinks' | 'end' | 'boss';
}

/** Reads the situation. */
export const ADAPTIVE: Policy = {
  plants: 'missing',
  shuns: null,
  harvest: 'adapt',
  shoot: 'worth',
  feed: [82, 97],
  rests: [55, 75],
  spares: false,
  hunts: true,
  broods: true,
  sidesteps: true,
  quenches: true,
  melts: true,
  fights: true,
  flames: true,
  leaves: false,
  gives: 'adapt',
  waters: true,
  drowns: false,
  lures: false,
  careful: true,
  nests: 'spare',
  upgrades: 'adapt',
  crafts: 'adapt',
  boon: 'adapt',
  village: 'spare',
  road: 'adapt',
  hurries: false,
  lingers: false,
};

const NO_CORN: Seeds = [Crop.Onion, Crop.Chili, Crop.Pumpkin];
const NO_CHILI: Seeds = [Crop.Corn, Crop.Onion, Crop.Pumpkin];
/** Turnips in the place of each one of the usual ones. */
const TURNIPS = {
  corn: [Crop.Turnip, Crop.Chili, Crop.Pumpkin],
  chili: [Crop.Corn, Crop.Turnip, Crop.Pumpkin],
  pumpkin: [Crop.Corn, Crop.Chili, Crop.Turnip],
} as const satisfies Record<string, Seeds>;
const NO_PUMPKIN: Seeds = [Crop.Corn, Crop.Chili, Crop.Onion];

/**
 * What `pnpm equilibrio` plays, by the name it shows. All but `adaptativa` follow the same rule whatever happens, so none
 * should win more than it does. What they do not say, they do as it does.
 */
export const STRATEGIES = {
  adaptativa: {},
  madura: { harvest: 'ripe' },
  inquieta: { harvest: 'restless' },
  despierta: { harvest: 'awaken' },
  maiz: { plants: [Crop.Corn] },
  chile: { plants: [Crop.Chili] },
  calabaza: { plants: [Crop.Pumpkin] },
  dispara: { shoot: 'always' },
  guarda: { shoot: 'never' },
  sinComida: { feed: null },
  daChile: { gives: 'chili' },
  daMaiz: { gives: 'corn' },
  sinChile: { gives: 'mild' },
  sinFuego: { flames: false },
  sinGranja: { plants: [] },
  temeraria: { harvest: 'awaken', shoot: 'never', careful: false },
  sinNidos: { nests: 'never' },
  nidosYa: { nests: 'always' },
  sinMejoras: { upgrades: 'never' },
  soloArmas: { upgrades: 'weapon' },
  soloGranja: { upgrades: 'farm' },
  soloTaller: { crafts: 'always' },
  sinTaller: { crafts: 'never' },
  siempreHuerto: { boon: Boon.ExtraBed },
  siempreGranero: { boon: Boon.DeepBarn },
  siempreFaroles: { boon: Boon.LiveLanterns },
  siempreRaices: { boon: Boon.StrongRoots },
  siempreAbono: { boon: Boon.Compost },
  siemprePozo: { boon: Boon.Well },
  siempreVolcan: { road: Biome.Volcano },
  siempreHielo: { road: Biome.Ice },
  todoAlPueblo: { village: 'all' },
  sinPueblo: { village: 'never' },
  sinParada: { village: 'never', hurries: true },
  seQueda: { lingers: true },
  seQuedaInquieta: { lingers: true, harvest: 'restless' },
  frena: { feed: [40, 66], gives: 'mild' },
  perdona: { spares: true },
  ignoraReina: { hunts: false },
  ignoraPuestas: { broods: false },
  noEsquiva: { sidesteps: false },
  ignoraRescoldo: { quenches: false },
  ignoraHambre: { melts: false },
  noDispara: { fights: false },
  // It lives on giving pumpkin to the beast, and what wakes up holds the Queen.
  aguantaReina: {
    hunts: false,
    plants: [Crop.Pumpkin],
    harvest: 'restless',
    shoot: 'never',
    feed: [99, 100],
    rests: [99, 100],
    upgrades: 'farm',
  },
  dejaPlantas: { leaves: true },
  seEsconde: { away: 'nights' },
  parpadea: { away: 'blinks' },
  todosFuera: { away: 'all' },
  faltaUno: { away: 'last' },
  seQuedaSolo: { away: 'end' },
  esquivaJefe: { away: 'boss' },
  // With the onion instead of each one of the others.
  sinLlevarMaiz: { seeds: NO_CORN },
  sinLlevarChile: { seeds: NO_CHILI },
  sinLlevarCalabaza: { seeds: NO_PUMPKIN },
  // Half of the farm of the same two, or a third of three: what each three crops give to whoever knows how to use them.
  mitadCalabaza: { plants: [Crop.Corn, Crop.Pumpkin] },
  mitadCebollaMaiz: { seeds: NO_PUMPKIN, plants: [Crop.Corn, Crop.Onion] },
  mitadCebollaCalabaza: { seeds: NO_CORN, plants: [Crop.Pumpkin, Crop.Onion] },
  mitadCebollaYChile: { seeds: NO_CORN, plants: [Crop.Pumpkin, Crop.Onion, Crop.Pumpkin, Crop.Onion, Crop.Chili] },
  tercioCebolla: { seeds: NO_CHILI, plants: [Crop.Corn, Crop.Pumpkin, Crop.Onion] },
  // It never waters: it plants enough onions for the beast to do it.
  noRiega: {
    seeds: NO_PUMPKIN,
    plants: [Crop.Onion, Crop.Corn, Crop.Onion, Crop.Chili],
    waters: false,
    gives: 'onion',
  },
  riegaLaBestia: { seeds: NO_PUMPKIN, gives: 'onion' },
  // So that the night finds the beast without hunger, for as long as it can or until there are no onions left.
  lloraAlAnochecer: { seeds: NO_CHILI, feed: [82, 100], rests: [55, 100], gives: 'dusk' },
  lloraSinParar: {
    seeds: NO_CHILI,
    plants: [Crop.Onion, Crop.Corn, Crop.Onion, Crop.Pumpkin],
    feed: [82, 100],
    rests: [55, 100],
    gives: 'sobs',
  },
  ahogaJefes: { seeds: NO_PUMPKIN, drowns: true },
  // The same with the turnip.
  nabosSinMaiz: { seeds: TURNIPS.corn },
  nabosSinChile: { seeds: TURNIPS.chili },
  nabosSinCalabaza: { seeds: TURNIPS.pumpkin },
  nabosConCebolla: { seeds: [Crop.Corn, Crop.Onion, Crop.Turnip] },
  nabosConCebollaYChile: { seeds: [Crop.Chili, Crop.Onion, Crop.Turnip] },
  nabosConCebollaYCalabaza: { seeds: [Crop.Pumpkin, Crop.Onion, Crop.Turnip] },
  // Those same pairs and nothing else: a turnip that adds nothing wins as much as they do, and one that is in the way, less.
  soloChileYCalabaza: { seeds: TURNIPS.corn, shuns: Crop.Turnip },
  soloMaizYCalabaza: { seeds: TURNIPS.chili, shuns: Crop.Turnip },
  soloMaizYChile: { seeds: TURNIPS.pumpkin, shuns: Crop.Turnip },
  soloMaizYCebolla: { seeds: [Crop.Corn, Crop.Onion, Crop.Turnip], shuns: Crop.Turnip },
  soloChileYCebolla: { seeds: [Crop.Chili, Crop.Onion, Crop.Turnip], shuns: Crop.Turnip },
  soloCalabazaYCebolla: { seeds: [Crop.Pumpkin, Crop.Onion, Crop.Turnip], shuns: Crop.Turnip },
  mitadNaboMaiz: { seeds: TURNIPS.pumpkin, plants: [Crop.Corn, Crop.Turnip] },
  mitadNaboCalabaza: { seeds: TURNIPS.chili, plants: [Crop.Pumpkin, Crop.Turnip] },
  // All of them for one thing: thrown at whoever comes, kept for the boss or given to the beast.
  siempreSenuelo: {
    seeds: TURNIPS.pumpkin,
    plants: [Crop.Turnip, Crop.Corn, Crop.Turnip, Crop.Chili],
    shoot: 'always',
  },
  senueloAlJefe: { seeds: TURNIPS.pumpkin, lures: true },
  daNabo: { seeds: TURNIPS.pumpkin, plants: [Crop.Turnip, Crop.Corn, Crop.Turnip, Crop.Chili], gives: 'thorns' },
  medio: { uncoordinated: 'shares' },
  aLoMismo: { uncoordinated: 'same' },
} as const satisfies Record<string, Strategy>;

export type StrategyName = keyof typeof STRATEGIES;

/** Whether a team of that size can play it: alone, whoever leaves stops the game. */
export const suits = (strategy: Strategy, players: number): boolean =>
  players > 1 || strategy.away === undefined || strategy.away === 'all';
