import { parseArgs } from 'node:util';
import { CROP_COUNT, EnemyKind } from '../../packages/shared/src/index.ts';
import { SCENARIOS, type ScenarioName } from '../../packages/shared/src/scenarios.ts';
import type { Net } from './wire.ts';

const DIRECTIONS = ['w', 'a', 's', 'd', 'wa', 'wd', 'sa', 'sd'] as const;
/** By the name of its id: tick, wasp... */
const KINDS = Object.keys(EnemyKind).map((name) => name.toLowerCase()) as Lowercase<keyof typeof EnemyKind>[];
const FOCUSES = ['jugador', 'mira', 'todo', 'parcela', 'enemigo', ...KINDS] as const;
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
  | { do: 'interact' }
  | { do: 'dash'; to: Direction }
  | { do: 'wait'; ms: number }
  | { do: 'capture' }
  | { do: 'burst'; frames: number; every: number; focus: Focus };

export interface Options {
  scenario: ScenarioName;
  steps: Step[];
  net: Net | null;
  browser: BrowserName;
  size: { width: number; height: number };
}

export const USAGE = `uso: pnpm ver <escenario> [--pasos "..."] [--red ms,variación] [--navegador chrome|firefox] [--tam 1280x720]
escenarios: ${Object.keys(SCENARIOS).join(', ')}
pasos, separados por espacios (ms es tiempo de juego; el mundo va de x=-300..300, y=-172..172, con el corazón en 0,0):
  mover:<w|a|s|d|wa|wd|sa|sd>[:ms]   sin ms sigue andando durante los pasos siguientes, hasta mover:alto
  apuntar:<x>:<y>                    a un punto del mundo; se mantiene
  disparar[:ms]                      sin ms, un tiro
  usar:<1-${CROP_COUNT}>  interactuar  esquivar:<dirección>
  esperar:<ms>
  captura                            pantalla entera
  rafaga:<n>:<ms>[:foco]             n fotogramas (2-24), uno cada ms, en una sola imagen. Foco: jugador, mira, todo,
                                     o parcela, enemigo, ${KINDS.join(', ')}:
                                     el más cercano al jugador cuando empieza, y lo sigue
Una acción empieza con el paso siguiente: "usar:3 rafaga:12:50" muestra la bomba desde el principio.
--red retrasa cada mensaje ms ± variación en cada sentido, sin desordenarlos, y añade un parón cada pocos segundos.
estado.json lista cada sonido del juego con su ms, para comprobar que lo que se ve también se oye. sonido.wav es la mezcla.
El tiempo es simulado: los fps que salen en la captura no dicen nada del rendimiento.`;

const DEFAULT_STEPS: Record<ScenarioName, string> = {
  humo: 'captura apuntar:200:40 disparar:300 mover:d:300 captura',
  granja: 'captura',
  escasez: 'captura interactuar captura esperar:3000 captura',
  'noche-48': 'captura',
  'pelea-48': 'captura',
  anochecer: 'rafaga:12:300:todo',
  juntos: 'captura',
  nidos: 'captura apuntar:-60:110 usar:1 rafaga:8:60:nest usar:2 rafaga:12:200:todo captura',
  enemigos: 'captura esperar:2000 captura esperar:2000 captura',
  derrota: 'captura esperar:2000 captura',
  'cuatro-jugadores': 'captura',
  estres: 'captura',
  ausente: 'captura',
};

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
  interactuar: { args: [0, 0], read: () => ({ do: 'interact' }) },
  esquivar: { args: [1, 1], read: ([to], step) => ({ do: 'dash', to: oneOf(to, DIRECTIONS, step) }) },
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

export function parseOptions(argv: string[]): Options {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      pasos: { type: 'string' },
      red: { type: 'string' },
      navegador: { type: 'string', default: 'chrome' },
      tam: { type: 'string', default: '1280x720' },
    },
  });
  if (positionals.length !== 1) throw new Error('hace falta un escenario');
  const scenario = oneOf(positionals[0], Object.keys(SCENARIOS) as ScenarioName[], 'escenario');

  let net: Options['net'] = null;
  if (values.red !== undefined) {
    const [ms, jitter = '0', ...rest] = values.red.split(',');
    if (rest.length > 0) throw new Error('--red: usa ms,variación');
    net = { ms: whole(ms, 0, 2000, '--red'), jitter: whole(jitter, 0, 2000, '--red') };
    if (net.jitter > net.ms) throw new Error('--red: la variación no puede superar al retraso');
  }
  const [width, height, ...rest] = values.tam.split('x');
  if (height === undefined || rest.length > 0) throw new Error('--tam: usa ANCHOxALTO, por ejemplo 1280x720');

  return {
    scenario,
    steps: parseSteps(values.pasos ?? DEFAULT_STEPS[scenario]),
    net,
    browser: oneOf(values.navegador, BROWSERS, '--navegador'),
    size: { width: whole(width, 320, 3840, '--tam'), height: whole(height, 240, 2160, '--tam') },
  };
}
