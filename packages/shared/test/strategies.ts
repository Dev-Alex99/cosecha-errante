import {
  Biome,
  Boon,
  Crop,
  Upgrade,
  type Seeds,
  type BiomeId,
  type BoonId,
  type CropKind,
  Guest,
  type GuestId,
  type UpgradeDef,
  type UpgradeId,
} from '../src/index.ts';
import type { Hands } from './thumbs.ts';

/** What a team does with the two decisions of the game, and what it leaves undone. */
export interface Policy {
  /** What it plants, in turns, or what is `missing` in the store. Empty: it ignores the farm. */
  plants: readonly CropKind[] | 'missing';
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
  /** Fires at the rest even with the Queen in the way. If not, she is not hurt even by accident. */
  crossfire: boolean;
  /** Breaks the nests that the Queen lays, if there is something to do it with. */
  broods: boolean;
  /** Gets out of the way of her charges. */
  sidesteps: boolean;
  /** The same as `hunts` for that of the volcano. */
  quenches: boolean;
  /** The same for that of the ice, and melts what it freezes. */
  melts: boolean;
  /**
   * Shoots while there is a boss. If not, from when it comes the team only looks after the farm and the beast, and makes
   * it cry if it `drowns`.
   */
  fights: boolean;
  /** Shoots chilli. If not, it is only food. */
  flames: boolean;
  /**
   * It keeps a chilli for each plate of the crust of the Rescoldo, and plants them if there are not enough. Whoever compares
   * upgrades needs it: if not, one that changes what is shot at the rest also changes how long that crust lasts.
   */
  keepsFlames: boolean;
  /**
   * It throws pumpkins as sparingly as whoever has the wick of the workshop, whether it has it or not. So do all that
   * compare one of its upgrades with an empty one: if not, half of what the wick wins alone is what the bot saves.
   */
  saves: boolean;
  /** In the last night it leaves every plant where it is. */
  leaves: boolean;
  /**
   * What it gives it. `adapt`: pumpkin if it is hurt, chilli to spare if with it the beast may arrive before the next night,
   * and otherwise whatever abounds of the rest. Or all the chilli, which is then not a weapon, as soon as there is any;
   * nothing but corn; or `mild`, never chilli. `onion`: an onion as soon as anything is dry, and otherwise as `adapt`.
   * `dusk`: the same, but all of them right before nightfall. `sobs`: one after another all night, so that it is never hungry.
   */
  gives: 'adapt' | 'chili' | 'corn' | 'mild' | 'onion' | 'dusk' | 'sobs';
  /** Waters by hand. If not, only the beast does, when it cries. */
  waters: boolean;
  /** Throws an onion at the boss as soon as it stops crying, whatever it is worth. */
  drowns: boolean;
  /** Steps back from enemies and dodges the blows it sees coming, not always in time. If not, it goes for them. */
  careful: boolean;
  /** When it breaks nests by day: with nothing else to do and enough food and weapons, as soon as it can, or never. */
  nests: 'spare' | 'always' | 'never';
  /** Which upgrade each one takes: the one that the moment asks for, always of the same family, or none at all. */
  upgrades: 'adapt' | UpgradeDef['family'] | 'never';
  /** Takes so many of the farm and then only weapons. Null: what `upgrades` says. */
  farmFirst: number | null;
  /** What the workshop makes: as any other, whenever it is on offer, or never. */
  crafts: 'adapt' | 'always' | 'never';
  /** What each one takes first, even if it was not on offer: to compare them. `Trial` gives them nothing, and takes its place. */
  first: UpgradeId | null;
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
  /** When whoever goes as the singer sings: to hold what does not fit in the store, or all night, whatever happens. */
  sings: 'need' | 'always';
  /** What it aims with. */
  hands: Hands;
  /** When the goatherd leads what is awake over the parasites: if there are several, whenever there is one, or never. */
  herds: 'need' | 'always' | 'never';
  /** When the glutton eats: what she needs and can be spared, whatever does anything to her, or never. */
  eats: 'need' | 'always' | 'never';
}

export interface Strategy extends Partial<Policy> {
  /** The crops it sets sail with, if they are not the usual ones. */
  seeds?: Seeds;
  /** Who each of them goes as, by their seat and in turns. Without it, as always. */
  guests?: readonly GuestId[];
  /** So many of them, by their seat, only take weapons, and the rest only what is for the farm. */
  gunners?: number;
  /**
   * Played by `botInput`, the bot that does not coordinate, instead of by a policy. They share the work without talking, or
   * all of them do the `same`.
   */
  uncoordinated?: 'shares' | 'same';
  /**
   * Who loses the connection: `all` of them for 20 s, in the second night, or the `last` one from the first night on,
   * in teams of two or more. With `nights`, that one hides: it goes away at every nightfall and is back at dawn.
   * With `end`, all but the first one leave for good as soon as the last fight of the journey begins, and with `third`, as
   * soon as its third stretch does.
   * With `boss`, those same ones leave right before each boss comes, and are back when it has been there for a while.
   * With `blinks`, all but the first hide only while the day turns into night or the night into day.
   */
  away?: 'all' | 'last' | 'nights' | 'blinks' | 'end' | 'third' | 'boss';
}

/** Reads the situation. */
export const ADAPTIVE: Policy = {
  plants: 'missing',
  harvest: 'adapt',
  shoot: 'worth',
  feed: [82, 97],
  rests: [55, 75],
  spares: false,
  hunts: true,
  crossfire: true,
  broods: true,
  sidesteps: true,
  quenches: true,
  melts: true,
  fights: true,
  flames: true,
  keepsFlames: false,
  saves: false,
  leaves: false,
  gives: 'adapt',
  waters: true,
  drowns: false,
  careful: true,
  nests: 'spare',
  upgrades: 'adapt',
  farmFirst: null,
  crafts: 'adapt',
  first: null,
  boon: 'adapt',
  village: 'spare',
  road: 'adapt',
  hurries: false,
  lingers: false,
  sings: 'need',
  hands: 'mouse',
  herds: 'need',
  eats: 'need',
};

const NO_CORN: Seeds = [Crop.Onion, Crop.Chili, Crop.Pumpkin];
const NO_CHILI: Seeds = [Crop.Corn, Crop.Onion, Crop.Pumpkin];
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
  unaDeArmas: { gunners: 1 },
  dosDeArmas: { gunners: 2 },
  trasUna: { farmFirst: 1 },
  trasDos: { farmFirst: 2 },
  soloTaller: { crafts: 'always', keepsFlames: true, saves: true },
  sinTaller: { crafts: 'never', keepsFlames: true, saves: true },
  primeroFuego: { crafts: 'never', keepsFlames: true, saves: true, first: Upgrade.SlowFire },
  primeroHonda: { crafts: 'never', keepsFlames: true, saves: true, first: Upgrade.OakSling },
  primeroMecha: { crafts: 'never', keepsFlames: true, saves: true, first: Upgrade.WickPumpkin },
  primeroSemilla: { crafts: 'never', keepsFlames: true, saves: true, first: Upgrade.WildSeed },
  primeroMazorca: { crafts: 'never', keepsFlames: true, saves: true, first: Upgrade.TightCob },
  primeroSazon: { crafts: 'never', keepsFlames: true, saves: true, first: Upgrade.Seasoning },
  primeroGrano: { crafts: 'never', keepsFlames: true, saves: true, first: Upgrade.HardGrain },
  primeroBrasa: { crafts: 'never', keepsFlames: true, saves: true, first: Upgrade.LongEmber },
  primeroPulpa: { crafts: 'never', keepsFlames: true, saves: true, first: Upgrade.HeavyPulp },
  primeroMano: { crafts: 'never', keepsFlames: true, saves: true, first: Upgrade.GoodHand },
  primeroPaciencia: { crafts: 'never', keepsFlames: true, saves: true, first: Upgrade.Patience },
  primeroRacion: { crafts: 'never', keepsFlames: true, saves: true, first: Upgrade.BigRation },
  primeroNada: { crafts: 'never', keepsFlames: true, saves: true, first: Upgrade.Trial },
  cantoraNada: { crafts: 'never', keepsFlames: true, saves: true, first: Upgrade.Trial, guests: [Guest.Singer] },
  cantoraFuego: { crafts: 'never', keepsFlames: true, saves: true, first: Upgrade.SlowFire, guests: [Guest.Singer] },
  cantoraHonda: { crafts: 'never', keepsFlames: true, saves: true, first: Upgrade.OakSling, guests: [Guest.Singer] },
  cantoraMecha: { crafts: 'never', keepsFlames: true, saves: true, first: Upgrade.WickPumpkin, guests: [Guest.Singer] },
  cantoraSemilla: { crafts: 'never', keepsFlames: true, saves: true, first: Upgrade.WildSeed, guests: [Guest.Singer] },
  cantoraMazorca: { crafts: 'never', keepsFlames: true, saves: true, first: Upgrade.TightCob, guests: [Guest.Singer] },
  cantoraSazon: { crafts: 'never', keepsFlames: true, saves: true, first: Upgrade.Seasoning, guests: [Guest.Singer] },
  arrieroNada: { crafts: 'never', keepsFlames: true, saves: true, first: Upgrade.Trial, guests: [Guest.Muleteer] },
  arrieroFuego: { crafts: 'never', keepsFlames: true, saves: true, first: Upgrade.SlowFire, guests: [Guest.Muleteer] },
  arrieroHonda: { crafts: 'never', keepsFlames: true, saves: true, first: Upgrade.OakSling, guests: [Guest.Muleteer] },
  arrieroMecha: {
    crafts: 'never',
    keepsFlames: true,
    saves: true,
    first: Upgrade.WickPumpkin,
    guests: [Guest.Muleteer],
  },
  arrieroSemilla: {
    crafts: 'never',
    keepsFlames: true,
    saves: true,
    first: Upgrade.WildSeed,
    guests: [Guest.Muleteer],
  },
  arrieroMazorca: {
    crafts: 'never',
    keepsFlames: true,
    saves: true,
    first: Upgrade.TightCob,
    guests: [Guest.Muleteer],
  },
  arrieroSazon: { crafts: 'never', keepsFlames: true, saves: true, first: Upgrade.Seasoning, guests: [Guest.Muleteer] },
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
  ignoraReina: { hunts: false, crossfire: false },
  aCiegasReina: { hunts: false },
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
  // With the inn. Of one of each, the rest go as always.
  cantora: { guests: [Guest.Singer] },
  arriero: { guests: [Guest.Muleteer] },
  posada: { guests: [Guest.Singer, Guest.Muleteer, Guest.Usual, Guest.Usual] },
  cantaSiempre: { guests: [Guest.Singer, Guest.Usual, Guest.Usual, Guest.Usual], sings: 'always' },
  cabrero: { guests: [Guest.Goatherd] },
  cabreroSinMas: { guests: [Guest.Goatherd], herds: 'never' },
  pastorea: { guests: [Guest.Goatherd], herds: 'always', harvest: 'awaken' },
  golosa: { guests: [Guest.Glutton] },
  noCome: { guests: [Guest.Glutton], eats: 'never' },
  comeSiempre: { guests: [Guest.Glutton], eats: 'always' },
  // One of each.
  posadaLlena: { guests: [Guest.Singer, Guest.Muleteer, Guest.Goatherd, Guest.Glutton] },
  cantanTodos: { guests: [Guest.Singer], sings: 'always' },
  seEsconde: { away: 'nights' },
  parpadea: { away: 'blinks' },
  todosFuera: { away: 'all' },
  faltaUno: { away: 'last' },
  seQuedaSolo: { away: 'end' },
  seQuedaSoloAntes: { away: 'third' },
  esquivaJefe: { away: 'boss' },
  // On a phone: whoever only touches the buttons, and whoever aims with the thumb.
  aToques: { hands: 'taps' },
  conPulgar: { hands: 'thumb' },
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
  // `noDispara`, but for the tears: whether they win on their own.
  soloLlora: { seeds: NO_PUMPKIN, drowns: true, fights: false },
  medio: { uncoordinated: 'shares' },
  aLoMismo: { uncoordinated: 'same' },
} as const satisfies Record<string, Strategy>;

export type StrategyName = keyof typeof STRATEGIES;
/** Those that only play if somebody asks for them: they compare what the workshop makes with `sinTaller`. */
export const ASKED: readonly string[] = Object.entries<Strategy>(STRATEGIES).flatMap(([name, { first }]) =>
  first == null ? [] : [name],
);

/** Whether a team of that size can play it: alone, whoever leaves stops the game, and a mixed team needs somebody of each. */
export const suits = (strategy: Strategy, players: number): boolean =>
  (players > 1 || strategy.away === undefined || strategy.away === 'all') && players > (strategy.gunners ?? 0);
