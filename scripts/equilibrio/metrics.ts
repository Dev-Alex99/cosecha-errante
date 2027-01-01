import { Crop, UPGRADES, Upgrade, type UpgradeId } from '../../packages/shared/src/index.ts';
import type { RunResult } from '../../packages/shared/test/run.ts';

export interface MetricDef {
  /** Null in the games where that did not happen: they do not count. */
  read: (r: RunResult) => number | null;
  /** For the report, next to the name. */
  unit: string;
  /** The game either has it or not, so its mean is a percentage. */
  percentage?: true;
}

const mean = (values: readonly number[]): number | null =>
  values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length;

/** Of the games that start that stretch, those that get over its last night. */
const passes = (stretch: number): MetricDef => ({
  read: (r) => {
    const there = r.stretches[stretch];
    return there ? (there.passed ? 100 : 0) : null;
  },
  unit: `% que supera la etapa ${stretch + 1}, de las que la empiezan`,
  percentage: true,
});

/** What the report shows, in this order. */
export const METRICS = {
  victorias: { read: (r) => (r.won ? 100 : 0), unit: '% que gana el viaje entero', percentage: true },
  desdePueblo: {
    read: (r) => (r.stretches.length > 1 ? (r.won ? 100 : 0) : null),
    unit: '% que gana el viaje, de las que salen del primer pueblo',
    percentage: true,
  },
  segundos: { read: (r) => r.seconds, unit: 'que dura la partida' },
  etapa1: passes(0),
  etapa2: passes(1),
  etapa3: passes(2),
  vidaEtapa2: { read: (r) => r.stretches[1]?.life ?? null, unit: 'de la bestia al empezar la segunda, si se empieza' },
  vidaEtapa3: { read: (r) => r.stretches[2]?.life ?? null, unit: 'de la bestia al empezar la tercera, si se empieza' },
  parada: {
    read: (r) => mean(r.stretches.flatMap(({ stop }) => stop || [])),
    unit: 'segundos en cada parada en el pueblo, con el camino',
  },
  entregadas: {
    read: (r) => mean(r.stretches.flatMap(({ stop, given }) => (stop > 0 ? [given] : []))),
    unit: 'unidades que recibe el pueblo en cada parada',
  },
  ocioEnElPueblo: {
    read: (r) => (r.stretches.some(({ stop }) => stop > 0) ? r.idleAtStop * 100 : null),
    unit: '% de la parada, quietos y sin tocar nada',
  },
  granero: { read: (r) => r.granary, unit: 'niveles del granero del pueblo al final' },
  nocheFinal: {
    read: (r) => mean(r.stretches.flatMap(({ night }) => night ?? [])),
    unit: 'cuál es la última de cada etapa, de las que llegan a ella',
  },
  espera: {
    read: (r) => mean(r.stretches.flatMap(({ waited }) => waited || [])),
    unit: 'segundos en cada paso hasta la última noche, si se llega',
  },
  finalALaVez: { read: (r) => r.finale?.crowd ?? null, unit: 'enemigos a la vez, de media, en la última noche' },
  finalVacio: { read: (r) => r.finale && r.finale.quiet * 100, unit: '% de la última noche sin ningún enemigo' },
  finalOcio: { read: (r) => r.finale && r.finale.idle * 100, unit: '% de la última noche, quietos' },
  reinaCae: { read: (r) => r.hunt?.seconds ?? null, unit: 'segundos hasta que cae la Reina del bosque, si cae' },
  reinaCome1: { read: (r) => r.hunt?.phases[0] ?? null, unit: 'segundos en los que solo come' },
  reinaAnida2: { read: (r) => r.hunt?.phases[1] ?? null, unit: 'segundos en los que también anida' },
  reinaEmbiste3: { read: (r) => r.hunt?.phases[2] ?? null, unit: 'segundos en los que embiste' },
  reinaCura: { read: (r) => r.hunt && r.hunt.healed * 100, unit: '% de su vida que recupera comiendo' },
  reinaPlantas: {
    read: (r) => r.hunt && r.hunt.plants * 100,
    unit: '% de su vida que le quitan las plantas despiertas',
  },
  reinaLagrimas: { read: (r) => r.hunt && r.hunt.tears * 100, unit: '% de su vida que le quitan las lágrimas' },
  reinaPiedras: { read: (r) => r.hunt && r.hunt.sling * 100, unit: '% de su vida que le quitan las piedras' },
  reinaCome: { read: (r) => r.hunt?.eaten ?? null, unit: 'plantas que se come parada' },
  reinaSuelta: { read: (r) => r.hunt?.dropped ?? null, unit: 'veces que se la hace soltar una planta' },
  reinaRehace: { read: (r) => r.hunt?.mended ?? null, unit: 'veces que se rehace porque nadie la ataca' },
  reinaCortada: { read: (r) => r.hunt?.torn ?? null, unit: 'veces que alguien la corta cuando se rehace' },
  reinaPone: { read: (r) => r.hunt?.laid ?? null, unit: 'nidos que pone' },
  reinaRotos: { read: (r) => r.hunt?.broken ?? null, unit: 'nidos suyos rotos antes de abrirse' },
  reinaEmbiste: { read: (r) => r.hunt?.charges ?? null, unit: 'embestidas' },
  reinaPilla: { read: (r) => r.hunt?.caught ?? null, unit: 'embestidas que dan a alguien' },
  reinaChoca: { read: (r) => r.hunt?.crashed ?? null, unit: 'embestidas que para una planta despierta' },
  ultimaCae: { read: (r) => r.last?.seconds ?? null, unit: 'segundos hasta que cae la Reina que vuelve, si cae' },
  ultimaCome1: { read: (r) => r.last?.phases[0] ?? null, unit: 'segundos en los que solo come' },
  ultimaAnida2: { read: (r) => r.last?.phases[1] ?? null, unit: 'segundos en los que también anida' },
  ultimaEmbiste3: { read: (r) => r.last?.phases[2] ?? null, unit: 'segundos en los que embiste' },
  ultimaCura: { read: (r) => r.last && r.last.healed * 100, unit: '% de su vida que recupera comiendo' },
  ultimaPlantas: {
    read: (r) => r.last && r.last.plants * 100,
    unit: '% de su vida que le quitan las plantas despiertas',
  },
  ultimaPiedras: { read: (r) => r.last && r.last.sling * 100, unit: '% de su vida que le quitan las piedras' },
  ultimaCome: { read: (r) => r.last?.eaten ?? null, unit: 'plantas que se come parada' },
  ultimaSuelta: { read: (r) => r.last?.dropped ?? null, unit: 'veces que se la hace soltar una planta' },
  ultimaPone: { read: (r) => r.last?.laid ?? null, unit: 'nidos que pone' },
  ultimaRotos: { read: (r) => r.last?.broken ?? null, unit: 'nidos suyos rotos antes de abrirse' },
  ultimaEmbiste: { read: (r) => r.last?.charges ?? null, unit: 'embestidas' },
  ultimaPilla: { read: (r) => r.last?.caught ?? null, unit: 'embestidas que dan a alguien' },
  ultimaChoca: { read: (r) => r.last?.crashed ?? null, unit: 'embestidas que para una planta despierta' },
  ultimaAlmacen: { read: (r) => r.back?.units ?? null, unit: 'unidades en el almacén al apagarse el falso amanecer' },
  ultimaMaduras: { read: (r) => r.back?.ripe ?? null, unit: 'plantas que se pueden cosechar entonces' },
  ultimaSinNada: {
    read: (r) => r.back && (r.back.dry / r.back.seconds) * 100,
    unit: '% del tiempo desde entonces con el almacén vacío',
  },
  rescoldoCae: { read: (r) => r.ember?.seconds ?? null, unit: 'segundos hasta que cae el Rescoldo, si cae' },
  rescoldoCostra: { read: (r) => r.ember?.crust ?? null, unit: 'segundos que le dura la costra' },
  rescoldoRojo: { read: (r) => r.ember?.heated ?? null, unit: 'veces que el chile lo pone al rojo' },
  rescoldoPlacas: { read: (r) => r.ember?.plates ?? null, unit: 'placas que le arranca una calabaza' },
  rescoldoLava: { read: (r) => r.ember?.scalded ?? null, unit: 'plantas que despierta su lava' },
  rescoldoPlantas: {
    read: (r) => r.ember && r.ember.plants * 100,
    unit: '% de su vida que le quitan las plantas despiertas',
  },
  botinJefe: { read: (r) => r.spoils?.left ?? null, unit: 'unidades que dejan los jefes, si dejan algo' },
  botinRecogido: {
    read: (r) => r.spoils && (r.spoils.taken / r.spoils.left) * 100,
    unit: '% de ellas que alguien recoge',
  },
  hambreCae: { read: (r) => r.hunger?.seconds ?? null, unit: 'segundos hasta que cae el Hambre Blanca, si cae' },
  hambreEscarcha: { read: (r) => r.hunger?.frost ?? null, unit: 'segundos que dura la escarcha' },
  hambreVentisca: { read: (r) => r.hunger?.blizzard ?? null, unit: 'segundos que dura la ventisca' },
  hambreCortada: { read: (r) => r.hunger?.cut ?? null, unit: 'veces que un golpe le corta el aliento' },
  hambreHallada: { read: (r) => r.hunger?.found ?? null, unit: 'veces que se la descubre en la nieve' },
  hambreHielo: { read: (r) => r.hunger?.frozen ?? null, unit: 'parcelas que congela' },
  hambreEspera: { read: (r) => r.hunger?.waited ?? null, unit: 'segundos que pasan heladas, sumando todas' },
  hambreCome: { read: (r) => r.hunger?.eaten ?? null, unit: 'unidades del almacén que se come' },
  hambrePlantas: {
    read: (r) => r.hunger && r.hunger.plants * 100,
    unit: '% de su vida que le quitan las plantas despiertas',
  },
  vidaBestia: { read: (r) => r.beastHp, unit: 'al final' },
  mordiscos: { read: (r) => r.bites, unit: 'vida que quitan a la bestia' },
  hambre: { read: (r) => r.hungry, unit: 'segundos sin comida' },
  masDeMedia: { read: (r) => r.half * 100, unit: '% de la partida con más de la mitad de la comida' },
  comidaDada: { read: (r) => r.fed.reduce((sum, food) => sum + food, 0), unit: 'puntos' },
  maizDado: { read: (r) => r.fed[Crop.Corn], unit: 'puntos de comida' },
  chileDado: { read: (r) => r.fed[Crop.Chili], unit: 'puntos de comida' },
  calabazaDada: { read: (r) => r.fed[Crop.Pumpkin], unit: 'puntos de comida' },
  cebollaDada: { read: (r) => r.fed[Crop.Onion], unit: 'puntos de comida' },
  riegaAMano: { read: (r) => r.onion.byHand, unit: 'parcelas que riegan los jugadores' },
  riegaLaBestia: { read: (r) => r.onion.byBeast, unit: 'parcelas que riega la bestia al llorar' },
  jefeLlora: {
    read: (r) => (r.onion.faced > 0 ? (r.onion.cried / r.onion.faced) * 100 : null),
    unit: '% del tiempo con un jefe, llorando',
  },
  jefeLloraSeguido: {
    read: (r) => (r.onion.faced > 0 ? r.onion.longest : null),
    unit: 'segundos seguidos que llora un jefe, como mucho',
  },
  prisa: { read: (r) => r.haste, unit: 'segundos que anda más deprisa por lo que comió' },
  vidaCurada: { read: (r) => r.healed, unit: 'vida que recupera la bestia' },
  comidaSobrante: { read: (r) => r.spare, unit: 'puntos sin usar al final' },
  cosechaMadura: { read: (r) => r.harvested.ripe, unit: 'unidades' },
  cosechaInquieta: { read: (r) => r.harvested.restless, unit: 'unidades' },
  delSuelo: { read: (r) => r.harvested.ground, unit: 'unidades, de despiertas y parásitos' },
  perdidas: { read: (r) => r.lost, unit: 'unidades que nadie recogió del suelo' },
  disparadas: { read: (r) => r.shot.reduce((sum, units) => sum + units, 0), unit: 'unidades' },
  dadasDeNoche: { read: (r) => r.dark.fed, unit: 'unidades que come la bestia de noche' },
  disparadasDeNoche: { read: (r) => r.dark.shot, unit: 'unidades' },
  parteDada: {
    read: (r) => (r.dark.fed + r.dark.shot > 0 ? (100 * r.dark.fed) / (r.dark.fed + r.dark.shot) : null),
    unit: '% de lo que se gasta de noche que es para la bestia',
  },
  enLaBoca: { read: (r) => r.dark.atMouth, unit: 'segundos de noche junto a la boca, entre todos' },
  canta: { read: (r) => r.sung * 100, unit: '% del tiempo que se canta' },
  savia: { read: (r) => r.sap, unit: 'de plantas despiertas que murieron' },
  mejoras: { read: (r) => r.upgrades, unit: 'elegidas por cada jugador' },
  granoDuro: { read: (r) => 100 * (r.took[Upgrade.HardGrain] ?? 0), unit: '% de los jugadores que la eligen' },
  brasaLarga: { read: (r) => 100 * (r.took[Upgrade.LongEmber] ?? 0), unit: '% de los jugadores que la eligen' },
  pulpaPesada: { read: (r) => 100 * (r.took[Upgrade.HeavyPulp] ?? 0), unit: '% de los jugadores que la eligen' },
  buenaMano: { read: (r) => 100 * (r.took[Upgrade.GoodHand] ?? 0), unit: '% de los jugadores que la eligen' },
  paciencia: { read: (r) => 100 * (r.took[Upgrade.Patience] ?? 0), unit: '% de los jugadores que la eligen' },
  racionGenerosa: { read: (r) => 100 * (r.took[Upgrade.BigRation] ?? 0), unit: '% de los jugadores que la eligen' },
  armas: {
    read: (r) => {
      const all = Object.entries(r.took).map(([id, part]) => ({ part, ...UPGRADES[Number(id) as UpgradeId] }));
      const taken = (some: typeof all): number => some.reduce((sum, { part }) => sum + part, 0);
      return r.upgrades > 0 ? (100 * taken(all.filter(({ family }) => family === 'weapon'))) / taken(all) : null;
    },
    unit: '% de las mejoras elegidas que son de arma',
  },
  fuegoLento: { read: (r) => 100 * (r.took[Upgrade.SlowFire] ?? 0), unit: '% de los jugadores que la eligen' },
  hondaDeRoble: { read: (r) => 100 * (r.took[Upgrade.OakSling] ?? 0), unit: '% de los jugadores que la eligen' },
  mazorcaPrieta: { read: (r) => 100 * (r.took[Upgrade.TightCob] ?? 0), unit: '% de los jugadores que la eligen' },
  calabazaDeMecha: { read: (r) => 100 * (r.took[Upgrade.WickPumpkin] ?? 0), unit: '% de los jugadores que la eligen' },
  semillaBrava: { read: (r) => 100 * (r.took[Upgrade.WildSeed] ?? 0), unit: '% de los jugadores que la eligen' },
  sazon: { read: (r) => 100 * (r.took[Upgrade.Seasoning] ?? 0), unit: '% de los jugadores que la eligen' },
  despertadas: { read: (r) => r.awakened, unit: 'plantas' },
  porHonda: { read: (r) => r.damage.sling, unit: 'vida quitada a enemigos' },
  porMaiz: { read: (r) => r.damage.crops[Crop.Corn], unit: 'vida quitada a enemigos' },
  porChile: { read: (r) => r.damage.crops[Crop.Chili], unit: 'vida quitada a enemigos' },
  porCalabaza: { read: (r) => r.damage.crops[Crop.Pumpkin], unit: 'vida quitada a enemigos' },
  porCebolla: { read: (r) => r.damage.crops[Crop.Onion], unit: 'vida quitada a enemigos' },
  porDespiertas: { read: (r) => r.damage.plants, unit: 'vida quitada a parásitos, al pisarlos' },
  bajas: { read: (r) => r.kills, unit: 'enemigos' },
  aLaVez: { read: (r) => r.crowd, unit: 'enemigos como mucho' },
  heridas: { read: (r) => r.wounds, unit: 'vida que pierden los jugadores' },
  caidas: { read: (r) => r.downs, unit: 'veces' },
  segundosCaidos: { read: (r) => r.down, unit: 'de todos los jugadores' },
  sinAyuda: { read: (r) => r.alone, unit: 'vida que cuesta a la bestia levantarse solo' },
  nidosRotos: { read: (r) => r.nests, unit: 'antes de que anochezca' },
  ocioDeDia: { read: (r) => r.idle * 100, unit: '% del día, quietos y sin tocar nada' },
  ocioDeNoche: { read: (r) => r.idleAtNight * 100, unit: '% de la noche, quietos y sin tocar nada' },
  juntosDeDia: { read: (r) => r.together * 100, unit: '% del día, haciendo algo al lado de otro que también' },
} as const satisfies Record<string, MetricDef>;

export type Metric = keyof typeof METRICS;
export const METRIC_NAMES = Object.keys(METRICS) as Metric[];
export const metricDef = (metric: Metric): MetricDef => METRICS[metric];
