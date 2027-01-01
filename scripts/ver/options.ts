import { parseArgs } from 'node:util';
import { LESSONS, type LessonName } from '../../packages/client/src/guide/names.ts';
import { BIOMES_BY_NAME, type BiomeName } from '../../packages/client/src/tour.ts';
import { CROP_COUNT, EnemyKind, type BiomeId } from '../../packages/shared/src/index.ts';
import { SCENARIOS, type ScenarioName } from '../../packages/shared/src/scenarios.ts';
import { readPart, type Part } from '../share/parts.ts';
import type { Net } from './wire.ts';

const DIRECTIONS = ['w', 'a', 's', 'd', 'wa', 'wd', 'sa', 'sd'] as const;
/** By the name of its id: tick, wasp... */
const KINDS = Object.keys(EnemyKind).map((name) => name.toLowerCase()) as Lowercase<keyof typeof EnemyKind>[];
const FOCUSES = ['jugador', 'mira', 'todo', 'parcela', 'enemigo', ...KINDS] as const;
/** As in the address of the game: `?bioma=hielo`. */
export const BIOMES = BIOMES_BY_NAME;
const BIOME_NAMES = Object.keys(BIOMES) as BiomeName[];
const BROWSERS = ['chrome', 'firefox'] as const;

export type Direction = (typeof DIRECTIONS)[number];
export type Focus = (typeof FOCUSES)[number];
export type BrowserName = (typeof BROWSERS)[number];

export type Step =
  /** Without `ms`, the player keeps walking during the following steps. A null direction stops. */
  | { do: 'move'; to: Direction | null; ms: number | null }
  | { do: 'aim'; x: number; y: number }
  /** Without `ms`, a single shot. */
  | { do: 'fire'; ms: number | null }
  | { do: 'use'; crop: number }
  /** Takes it in the hand, without shooting it. */
  | { do: 'choose'; crop: number }
  | { do: 'interact' }
  /** Opens or closes the choice of an upgrade. With it open, `choose` takes one of the cards. */
  | { do: 'upgrades' }
  /** Opens the menu over the game, or closes it. */
  | { do: 'pause' }
  | { do: 'dash'; to: Direction }
  /** The beast gets to another biome, as at dawn. */
  | { do: 'sail'; to: BiomeId }
  | { do: 'wait'; ms: number }
  | { do: 'capture' }
  | { do: 'burst'; frames: number; every: number; focus: Focus };

export interface Options {
  scenario: ScenarioName;
  steps: Step[];
  net: Net | null;
  browser: BrowserName;
  size: { width: number; height: number };
  /** Where the beast walks. Without it, wherever the scenario says. */
  biome?: BiomeId | null;
  /** Only the first pack of drawings arrives. */
  plain?: boolean;
  /** On a phone: with fingers, and with two pixels of the screen in each one of the page. */
  touch?: boolean;
  /** What the beast has not taught yet. Without it, whoever plays knows it all. */
  lessons?: readonly LessonName[];
}

/** Two versions to be compared: a commit and this copy. */
export interface Contest {
  against: string;
  games: Options[];
  /** Only some of those games, for whoever joins them. */
  part?: Part;
  /** Where all the parts are. Then nothing is played. */
  joins?: string;
}

export const USAGE = `uso: pnpm ver <escenario> [--pasos "..."] [--red ms,variación] [--navegador chrome|firefox] [--tam 1280x720] [--bioma <nombre>] [--sin-partes] [--dedo] [--guia toda|<lección>,...]
     pnpm ver <escenarios|todos> --contra <commit> [--pasos "..."] [--red ms,variación] [--tam 1280x720]
                                                   [--parte 1/8 | --juntar <carpeta>]
escenarios: ${Object.keys(SCENARIOS).join(', ')}
pasos, separados por espacios (ms es tiempo de juego; el mundo va de x=-300..300, y=-172..172, con el corazón en 0,0):
  mover:<w|a|s|d|wa|wd|sa|sd>[:ms]   sin ms sigue andando durante los pasos siguientes, hasta mover:alto
  apuntar:<x>:<y>                    a un punto del mundo; se mantiene
  disparar[:ms]                      sin ms, un tiro
  usar:<1-${CROP_COUNT}>  elegir:<1-${CROP_COUNT}>  interactuar  esquivar:<dirección>
  mejoras                            abre las cartas, pasa a las otras si hay dos cosas que elegir, y las cierra; elegir:<n> toma una
  pausa                              abre el menú de pausa, o lo cierra; con él abierto, después solo cabe captura o pausa
  bioma:<${BIOME_NAMES.join('|')}>       la bestia llega a otro bioma, como al cruzar un paso
  esperar:<ms>
  captura                            pantalla entera
  rafaga:<n>:<ms>[:foco]             n fotogramas (2-24), uno cada ms, en una sola imagen. Foco: jugador, mira, todo,
                                     o parcela, enemigo, ${KINDS.join(', ')}:
                                     el más cercano al jugador cuando empieza, y lo sigue
Una acción empieza con el paso siguiente: "usar:3 rafaga:12:50" muestra la bomba desde el principio.
--red retrasa cada mensaje ms ± variación en cada sentido, sin desordenarlos, y añade un parón cada pocos segundos.
--bioma empieza en ese bioma: ${BIOME_NAMES.join(', ')}.
--sin-partes enseña el juego mientras solo ha llegado la primera parte de los dibujos: el resto son figuras sencillas.
--dedo es un teléfono, con los botones en la pantalla. Su tamaño en horizontal: --tam 844x390 o --tam 667x375.
--guia juega como quien aún no sabe esas cosas, y la bestia se las enseña: toda, o ${LESSONS.join(', ')}.
estado.json lista cada sonido del juego con su ms, para comprobar que lo que se ve también se oye. sonido.wav es la mezcla.
--contra juega lo mismo con el código de ese commit y con el de esta copia, con sus cambios sin guardar, y compara cada
cuadro, punto por punto. Si alguno cambia, termina con 1 y deja el primero en .verify/ver/contra/<escenario>/. La
interfaz se compara aparte, tras cada paso. Sin --pasos, el jugador hace un poco de todo.
--parte compara solo la primera de ocho partes de esos escenarios y la deja en .verify/partes; --juntar no juega nada: dice
lo que han visto todas las que hay en esa carpeta. Lo hace la CI, sin ocupar esta máquina:
gh workflow run comparar.yml -f rama=<rama> -f orden='ver todos --contra origin/main'.
El tiempo es simulado y no dice nada del rendimiento: para eso, pnpm medir.`;

const DEFAULT_STEPS: Record<ScenarioName, string> = {
  humo: 'captura apuntar:200:40 disparar:300 mover:d:300 captura',
  granja: 'captura',
  escasez: 'captura interactuar captura esperar:3000 captura',
  montones:
    'captura apuntar:-38:-30 disparar:150 rafaga:16:50:mira interactuar rafaga:12:50:jugador usar:1 rafaga:12:50:jugador esperar:6300 captura rafaga:12:100:todo esperar:3000 captura',
  'noche-48': 'captura',
  'brasas-48': 'captura rafaga:8:100:todo',
  'pelea-48': 'captura',
  'mejoras-noche': 'esperar:200 mejoras rafaga:8:90:todo captura elegir:2 rafaga:8:90:todo',
  anochecer: 'rafaga:12:300:todo',
  atardecer: 'rafaga:18:500:todo',
  'noche-superada': 'esperar:1300 rafaga:18:300:todo',
  // The night light goes out meanwhile: with a wait instead, nobody would paint its last frame.
  amanecer: 'esperar:1200 captura rafaga:12:300:todo captura',
  eleccion: 'esperar:900 captura mejoras rafaga:8:90:todo captura elegir:1 rafaga:18:120:todo captura',
  'eleccion-4':
    'esperar:300 mejoras esperar:600 captura elegir:2 rafaga:8:90:todo captura mejoras esperar:600 captura mejoras esperar:600 captura',
  caparazon: 'captura interactuar rafaga:16:50:parcela rafaga:12:200:todo esperar:4000 captura',
  juntos: 'captura',
  nidos: 'captura apuntar:-60:110 usar:1 rafaga:8:60:nest usar:2 rafaga:12:200:todo captura',
  enemigos: 'captura esperar:2000 captura esperar:2000 captura',
  derrota: 'captura esperar:2000 captura',
  percances: 'rafaga:24:60:todo captura',
  'cuatro-jugadores': 'captura',
  estres: 'captura',
  ausente: 'captura',
  huertos: 'rafaga:20:100:todo captura',
  cebollas: 'rafaga:8:120:todo captura',
  nana: 'esperar:2500 captura',
  'llegada-al-valle': 'apuntar:40:-30 disparar esperar:5500 rafaga:24:300:todo',
  'dos-grupos': 'esperar:500 apuntar:80:44 usar:2 esperar:900 apuntar:98:44 usar:3 rafaga:16:60:mira',
  'ultimo-momento': 'esperar:550 mover:wa:200 mover:a:150 esperar:250 interactuar rafaga:16:60:parcela',
  'demasiado-tarde': 'esperar:1000 mover:a:900 rafaga:16:60:parcela',
  llanto: 'apuntar:76:0 usar:3 rafaga:24:80:mira captura',
  'llanto-jefe': 'apuntar:-120:-36 usar:3 rafaga:20:120:embercolossus rafaga:20:120:embercolossus',
  'cebolla-despierta':
    'apuntar:300:-2 disparar:600 rafaga:24:60:onion disparar:900 rafaga:24:60:onion disparar:1200 rafaga:24:80:onion',
  'cebolla-boca': 'elegir:3 apuntar:390:0 esperar:4500 interactuar rafaga:24:120:mira interactuar rafaga:16:200:todo',
  reina: 'rafaga:24:250:nestqueen rafaga:24:250:nestqueen rafaga:24:250:nestqueen',
  'reina-vuelve': 'apuntar:-60:-50 disparar:400 rafaga:12:150:todo',
  'reina-furiosa': 'esperar:600 rafaga:12:150:todo',
  'reina-48': 'captura esperar:1500 captura esperar:1500 captura',
  'reina-cae': 'apuntar:120:-40 disparar:900 rafaga:24:240:todo captura',
  'reina-anida': 'apuntar:-110:-40 rafaga:24:120:nestqueen usar:2 rafaga:16:90:todo captura',
  'reina-se-rehace': 'rafaga:24:110:nestqueen captura',
  'reina-cortada': 'esperar:1500 apuntar:70:-60 disparar:500 rafaga:24:60:nestqueen captura',
  'reina-se-rompe': 'apuntar:90:-40 disparar rafaga:24:110:nestqueen rafaga:24:110:nestqueen',
  'reina-embiste': 'rafaga:24:80:todo rafaga:24:80:nestqueen mover:s:600 rafaga:24:120:nestqueen',
  'reina-choca': 'rafaga:24:90:todo rafaga:16:120:nestqueen',
  'reina-embiste-4': 'rafaga:24:120:todo captura rafaga:24:120:todo captura',
  'aurora-falsa': 'rafaga:24:150:todo rafaga:24:150:todo rafaga:16:200:lastqueen captura',
  'aurora-falsa-4': 'rafaga:24:300:todo captura',
  'ultima-reina': 'rafaga:24:200:lastqueen captura rafaga:24:200:lastqueen',
  'ultima-reina-4': 'captura rafaga:24:200:todo captura',
  'ultima-reina-furiosa': 'esperar:600 rafaga:12:200:todo captura',
  'ultima-reina-embiste': 'rafaga:24:80:todo mover:d:500 rafaga:24:100:todo captura',
  'ultima-reina-cae': 'apuntar:90:-30 disparar rafaga:24:130:todo rafaga:24:200:todo captura',
  'ultima-reina-cae-4': 'apuntar:40:-30 disparar rafaga:24:240:todo captura',
  // The light goes out over the field before anything is told: the scene, and then the tree.
  'final-4': 'apuntar:40:-30 disparar esperar:5500 rafaga:24:300:todo esperar:9000 captura',
  'final-solo': 'esperar:600 rafaga:24:220:todo esperar:8000 captura',
  rescoldo: 'rafaga:24:250:embercolossus rafaga:24:250:embercolossus',
  'rescoldo-placa':
    'apuntar:60:-10 usar:2 rafaga:12:150:embercolossus usar:3 rafaga:12:150:embercolossus rafaga:12:200:todo',
  'rescoldo-lava': 'rafaga:24:200:todo rafaga:24:250:todo',
  'rescoldo-corazon': 'rafaga:24:150:todo rafaga:12:150:embercolossus',
  'rescoldo-4': 'rafaga:24:250:todo captura',
  'rescoldo-cae': 'apuntar:80:-20 disparar:900 rafaga:16:150:todo',
  'rescoldo-ultimo': 'apuntar:80:-20 disparar:900 rafaga:24:200:todo captura',
  hambre: 'rafaga:24:200:whitehunger rafaga:24:200:todo',
  'hambre-golpe': 'rafaga:20:100:whitehunger',
  'hambre-hielo': 'captura interactuar rafaga:12:100:parcela apuntar:-112:-74 usar:2 rafaga:12:100:todo',
  'hambre-ventisca': 'rafaga:24:150:todo rafaga:24:150:whitehunger',
  'hambre-farol': 'rafaga:24:150:todo rafaga:24:150:whitehunger',
  'hambre-almacen': 'rafaga:24:150:todo mover:d:1300 interactuar esperar:300 captura',
  'hambre-4': 'rafaga:24:250:todo captura',
  'hambre-cae': 'apuntar:80:-20 disparar:900 rafaga:16:150:todo',
  aviso: 'rafaga:24:300:parcela esperar:1200 rafaga:24:300:parcela',
  'aviso-noche': 'esperar:1000 rafaga:24:300:parcela',
  avisos: 'captura rafaga:18:450:todo',
  savia:
    'apuntar:-20:72 disparar:300 rafaga:12:80:todo mejoras captura elegir:1 rafaga:12:60 apuntar:-150:80 usar:3 rafaga:12:60:todo captura',
  'grano-duro': 'apuntar:0:80 rafaga:12:40:todo usar:1 rafaga:16:33:tick esperar:300 usar:1 rafaga:12:33:todo captura',
  // By day: water, pull out and go to the mouth. Then the same plants at night.
  'mejoras-granja':
    'captura interactuar rafaga:16:40:parcela mover:d:160 interactuar rafaga:16:40:parcela mover:s:500 mover:d:1300 interactuar rafaga:16:60:todo esperar:7000 captura',
  llegada: 'captura esperar:5500 rafaga:16:200:todo captura',
  'ultima-noche': 'captura esperar:1600 rafaga:16:200:todo captura esperar:1500 rafaga:16:200:todo captura',
  'ultima-noche-4': 'captura esperar:1600 rafaga:16:200:todo captura esperar:1500 rafaga:16:200:todo captura',
  'ultimo-amanecer': 'captura esperar:800 rafaga:24:200:todo captura',
  // The pass opens after a second, and the beast goes through it and down to the village.
  etapa: 'captura esperar:800 rafaga:24:500:todo captura',
  'etapa-4': 'captura esperar:800 rafaga:24:500:todo captura',
  // Hands over what it asks for, and then goes back.
  pueblo: 'captura interactuar esperar:300 interactuar esperar:300 captura mover:a:2500 captura',
  'pueblo-lejos': 'captura mover:d:4000 captura mover:d:2500 captura',
  // They fall asleep, and stretch when the player is back.
  vela: 'captura mover:d:250 rafaga:12:160:todo captura mover:a:250 rafaga:12:120:todo captura',
  'pueblo-4': 'captura rafaga:12:300:todo captura',
  granero: 'captura interactuar rafaga:16:60 captura',
  // One thing after another, while the neighbours hammer. Then the walls that are already there.
  obra: 'captura interactuar rafaga:16:80 interactuar esperar:500 interactuar esperar:500 usar:2 interactuar rafaga:16:120 captura',
  // The relic and the pumpkin: the tower goes up, and there is something new to say.
  semillero: 'captura interactuar esperar:500 usar:3 interactuar rafaga:16:120:todo captura',
  taller: 'captura interactuar rafaga:16:120:todo interactuar rafaga:24:120:todo captura',
  'mejoras-taller': 'esperar:200 mejoras esperar:600 captura elegir:2 rafaga:8:90:jugador captura',
  'mejoras-taller-2': 'esperar:200 mejoras esperar:600 captura elegir:2 rafaga:8:90:jugador captura',
  'mejoras-taller-3': 'esperar:200 mejoras esperar:600 captura elegir:2 rafaga:8:90:jugador captura',
  'mejoras-taller-4': 'esperar:200 mejoras esperar:600 captura elegir:1 esperar:600 captura',
  'fuego-lento':
    'apuntar:-120:42 usar:2 rafaga:4:100:tick rafaga:12:50:tick rafaga:12:400:tick captura rafaga:16:200:tick captura',
  'honda-roble': 'apuntar:0:28 disparar rafaga:12:40:jugador disparar rafaga:12:40:tick captura',
  'mazorca-prieta': 'apuntar:100:40 usar:1 rafaga:16:33:jugador captura usar:1 rafaga:12:40:tick captura',
  'calabaza-mecha': 'apuntar:-10:44 usar:3 rafaga:20:33:mira captura rafaga:24:33:mira',
  'semilla-brava': 'captura rafaga:12:120:todo interactuar rafaga:12:60:jugador captura',
  // Its bed, and then the other one: a longer way than usual.
  carretilla:
    'captura interactuar rafaga:12:60:jugador mover:d:1200 rafaga:8:60:jugador captura mover:d:1300 interactuar rafaga:12:60:jugador captura',
  sazon:
    'esperar:2600 apuntar:345:-12 elegir:2 interactuar rafaga:16:90:mira captura esperar:1800 elegir:3 interactuar rafaga:16:90:mira captura',
  espinas: 'captura rafaga:12:100:todo captura',
  'taller-4': 'rafaga:6:150:todo mover:a:500 rafaga:12:60:todo captura',
  mirador: 'captura interactuar esperar:500 usar:3 interactuar rafaga:16:120:todo captura',
  'rumbo-4': 'captura mejoras esperar:600 captura elegir:1 rafaga:8:90:todo captura mejoras esperar:600 captura',
  'pueblo-en-pie': 'captura rafaga:12:300:todo captura',
  // What a boss left stays there until the beast goes on, twelve seconds later.
  botin: 'captura mover:d:400 captura esperar:10500 rafaga:16:250:todo captura',
  posada: 'captura interactuar rafaga:16:150:todo esperar:1500 captura',
  // The level, and then all that blooms.
  sombreros: 'captura interactuar esperar:3700 rafaga:24:200:todo captura',
  cabrero: 'captura rafaga:16:200:todo captura',
  'cabrero-4': 'captura rafaga:12:400:todo captura',
  golosa:
    'apuntar:252:300 captura interactuar rafaga:10:70 elegir:3 interactuar rafaga:12:150 elegir:2 interactuar mover:a rafaga:12:80 captura',
  canto: 'esperar:2500 captura rafaga:12:150 mover:d:300 rafaga:6:100',
  'canto-4': 'esperar:2500 captura rafaga:8:150:todo',
  arriero: 'captura interactuar rafaga:12:80:todo captura',
  'arriero-harta': 'interactuar rafaga:14:80:todo captura interactuar rafaga:12:80:todo',
  'arriero-sazon':
    'elegir:2 interactuar rafaga:16:80:todo captura esperar:1800 elegir:3 interactuar rafaga:16:80:todo captura',
  'arriero-noche': 'esperar:500 interactuar esperar:250 captura rafaga:9:100:todo',
  partida: 'captura esperar:3500 rafaga:24:200:todo captura',
  boca: 'elegir:2 captura interactuar rafaga:12:180:todo captura',
  // It eats one and another, and then nothing more fits: once, and as whoever holds the key gives it.
  harta:
    'elegir:1 apuntar:390:10 interactuar esperar:1200 interactuar esperar:900 interactuar rafaga:12:110:mira captura interactuar esperar:200 interactuar esperar:200 interactuar esperar:200 interactuar rafaga:12:110:mira captura',
  'boca-4': 'mover:d:700 esperar:500 captura',
};

/** A bit of everything the player can do, for whoever compares two versions. */
const TOUR =
  'disparar:600 usar:1 mover:d:400 usar:2 captura mover:wa:400 usar:3 esquivar:s disparar:600 interactuar esperar:800 captura';

const MAX_MS = 120_000;

function oneOf<T extends string>(value: string, allowed: readonly T[], what: string): T {
  const found = allowed.find((a) => a === value);
  if (found === undefined) throw new Error(`${what}: "${value}" no vale; usa ${allowed.join(', ')}`);
  return found;
}

function whole(value: string, min: number, max: number, what: string): number {
  const n = Number(value);
  if (!/^-?\d+$/.test(value) || n < min || n > max)
    throw new Error(`${what}: "${value}" no vale; usa un entero de ${min} a ${max}`);
  return n;
}

/** The closed list of steps: name, how many arguments it takes and how to read them. */
const STEPS: Record<string, { args: [min: number, max: number]; read: (args: string[], step: string) => Step }> = {
  mover: {
    args: [1, 2],
    read: ([to, ms], step) => {
      if (to === 'alto' && ms === undefined) return { do: 'move', to: null, ms: null };
      return {
        do: 'move',
        to: oneOf(to, DIRECTIONS, step),
        ms: ms === undefined ? null : whole(ms, 1, MAX_MS, step),
      };
    },
  },
  apuntar: {
    args: [2, 2],
    read: ([x, y], step) => ({ do: 'aim', x: whole(x, -2000, 2000, step), y: whole(y, -2000, 2000, step) }),
  },
  disparar: {
    args: [0, 1],
    read: ([ms], step) => ({ do: 'fire', ms: ms === undefined ? null : whole(ms, 1, MAX_MS, step) }),
  },
  usar: { args: [1, 1], read: ([crop], step) => ({ do: 'use', crop: whole(crop, 1, CROP_COUNT, step) }) },
  elegir: { args: [1, 1], read: ([crop], step) => ({ do: 'choose', crop: whole(crop, 1, CROP_COUNT, step) }) },
  mejoras: { args: [0, 0], read: () => ({ do: 'upgrades' }) },
  pausa: { args: [0, 0], read: () => ({ do: 'pause' }) },
  interactuar: { args: [0, 0], read: () => ({ do: 'interact' }) },
  esquivar: { args: [1, 1], read: ([to], step) => ({ do: 'dash', to: oneOf(to, DIRECTIONS, step) }) },
  bioma: { args: [1, 1], read: ([name], step) => ({ do: 'sail', to: BIOMES[oneOf(name, BIOME_NAMES, step)] }) },
  esperar: { args: [1, 1], read: ([ms], step) => ({ do: 'wait', ms: whole(ms, 1, MAX_MS, step) }) },
  captura: { args: [0, 0], read: () => ({ do: 'capture' }) },
  rafaga: {
    args: [2, 3],
    read: ([frames, every, focus = 'jugador'], step) => ({
      do: 'burst',
      frames: whole(frames, 2, 24, step),
      every: whole(every, 10, 2000, step),
      focus: oneOf(focus, FOCUSES, step),
    }),
  },
};

export function parseSteps(text: string): Step[] {
  const steps = text
    .split(/\s+/)
    .filter(Boolean)
    .map((step) => {
      const [name, ...args] = step.split(':');
      const known = Object.hasOwn(STEPS, name) ? STEPS[name] : undefined;
      if (!known) throw new Error(`"${name}" no es un paso; usa ${Object.keys(STEPS).join(', ')}`);
      if (args.length < known.args[0] || args.length > known.args[1])
        throw new Error(`"${step}" no tiene los datos que necesita ${name}`);
      return known.read(args, step);
    });
  // A run that leaves no picture at its end is of no use to whoever looks at it.
  const last = steps.at(-1)?.do;
  if (last !== 'capture' && last !== 'burst') steps.push({ do: 'capture' });
  return steps;
}

const SHARED_FLAGS = {
  pasos: { type: 'string' },
  red: { type: 'string' },
  tam: { type: 'string', default: '1280x720' },
} as const;
const ALL = Object.keys(SCENARIOS) as ScenarioName[];

function readNet(red: string | undefined): Net | null {
  if (red === undefined) return null;
  const [ms, jitter = '0', ...rest] = red.split(',');
  if (rest.length > 0) throw new Error('--red: usa ms,variación');
  const net = { ms: whole(ms, 0, 2000, '--red'), jitter: whole(jitter, 0, 2000, '--red') };
  if (net.jitter > net.ms) throw new Error('--red: la variación no puede superar al retraso');
  return net;
}

function readSize(tam: string): Options['size'] {
  const [width, height, ...rest] = tam.split('x');
  if (height === undefined || rest.length > 0) throw new Error('--tam: usa ANCHOxALTO, por ejemplo 1280x720');
  return { width: whole(width, 320, 3840, '--tam'), height: whole(height, 240, 2160, '--tam') };
}

export function parseOptions(argv: string[]): Options {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      ...SHARED_FLAGS,
      navegador: { type: 'string', default: 'chrome' },
      bioma: { type: 'string' },
      'sin-partes': { type: 'boolean' },
      dedo: { type: 'boolean' },
      guia: { type: 'string' },
    },
  });
  if (positionals.length !== 1) throw new Error('hace falta un escenario');
  const scenario = oneOf(positionals[0], ALL, 'escenario');
  return {
    scenario,
    net: readNet(values.red),
    steps: parseSteps(values.pasos ?? DEFAULT_STEPS[scenario]),
    browser: oneOf(values.navegador, BROWSERS, '--navegador'),
    size: readSize(values.tam),
    biome: values.bioma === undefined ? undefined : BIOMES[oneOf(values.bioma, BIOME_NAMES, '--bioma')],
    plain: values['sin-partes'] ?? false,
    touch: values.dedo ?? false,
    lessons: values.guia === 'toda' ? LESSONS : values.guia?.split(',').map((name) => oneOf(name, LESSONS, '--guia')),
  };
}

/** Null if it is not asked to compare. */
export function parseContest(argv: string[]): Contest | null {
  if (!argv.some((arg) => arg.startsWith('--contra'))) return null;
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { ...SHARED_FLAGS, contra: { type: 'string' }, parte: { type: 'string' }, juntar: { type: 'string' } },
  });
  if (!values.contra) throw new Error('--contra: falta el commit');
  if (values.parte !== undefined && values.juntar !== undefined) throw new Error('--parte no vale con --juntar');
  if (positionals.length === 0) throw new Error('hace falta un escenario, varios o "todos"');
  const names = positionals.join() === 'todos' ? ALL : positionals.map((name) => oneOf(name, ALL, 'escenario'));
  const shared = {
    steps: parseSteps(values.pasos ?? TOUR),
    net: readNet(values.red),
    browser: 'chrome' as const,
    size: readSize(values.tam),
  };
  return {
    against: values.contra,
    games: [...new Set(names)].map((scenario) => ({ scenario, ...shared })),
    ...(values.parte === undefined ? {} : { part: readPart(values.parte) }),
    ...(values.juntar === undefined ? {} : { joins: values.juntar }),
  };
}
