import type { Scene } from '../../packages/client/src/sound/sounds.ts';
import type { ScenarioName } from '../../packages/shared/src/scenarios.ts';
import type { BIOMES } from '../ver/options.ts';

/** In seconds. The music goes at 80 beats a minute, and every cut falls on one. */
export const BEAT = 0.75;

/** What the camera looks at, in the units of the world. `scale`: pixels for each of them in a picture 720 high. */
export interface Camera {
  x: number;
  y: number;
  scale: number;
  /** From 0, by day, to 1. */
  dark: number;
}

interface Told {
  beats: number;
  /** In the bar under the picture. */
  words?: string;
}
/** A piece of the scene that opens the game, from that second of it. */
export interface Scened extends Told {
  scene: number;
}
/** A piece of a game. */
export interface Played extends Told {
  on: ScenarioName;
  biome?: keyof typeof BIOMES;
  /** As those of `pnpm ver`. All of them take a multiple of 50 ms, which is a whole number of frames. */
  steps: string;
  /** When it starts to be seen, in ms from the first step. */
  from: number;
  /** Without it, the one of the game. */
  camera?: Camera;
}
/** A piece of the scene with which a journey is won, from that second of it. `on`: a game about to be won. */
export interface Ended extends Told {
  on: ScenarioName;
  steps: string;
  ends: number;
  /** The name of the game grows over it. */
  named?: boolean;
}
export type Shot = Scened | Played | Ended;

/**
 * The scene of the end is over before the video is. From here on its last moment is seen again and again: everybody goes
 * through a whole jump, and nothing else moves.
 */
const LAST = { from: 5.5, long: 13 / 30 };
export const momentOf = (time: number): number =>
  time < LAST.from ? time : LAST.from + ((time - LAST.from) % LAST.long);

/** The same plant, by day and by night. */
const PLANT = { x: -92, y: 76, scale: 4.4 };

/** The last stone is thrown, and the beast gets where it was going. */
const WON = { on: 'llegada-al-valle', steps: 'apuntar:40:-30 disparar' } as const;

/** In the order in which they are seen: https://github.com/Dev-Alex99/cosecha-errante/issues/313 */
export const SHOTS = {
  huerto: { beats: 3, scene: 0.4 },
  ojo: { beats: 3, scene: 6.5 },
  levanta: { beats: 4, scene: 9.6 },
  llama: { beats: 2, scene: 14.1 },
  planta: {
    beats: 4,
    words: 'Planta en su lomo.',
    on: 'boca-4',
    steps: 'esperar:1600 mover:d:700 interactuar esperar:900 mover:a:1500',
    from: 1700,
    camera: { x: 140, y: -18, scale: 2.8, dark: 0 },
  },
  dispara: {
    beats: 4,
    words: 'Dispara tu cosecha…',
    on: 'dos-grupos',
    steps: 'apuntar:80:44 esperar:500 usar:2 esperar:900 apuntar:98:44 usar:3',
    from: 200,
    camera: { x: 62, y: 34, scale: 4, dark: 1 },
  },
  come: {
    beats: 4,
    words: '…o dásela a ella.',
    on: 'boca',
    steps: 'elegir:2 esperar:300 interactuar',
    from: 200,
    camera: { x: 415, y: 4, scale: 5.4, dark: 0 },
  },
  cosecha: {
    beats: 3,
    words: 'Coséchala a tiempo…',
    on: 'ultimo-momento',
    steps: 'esperar:550 mover:wa:200 mover:a:150 esperar:250 interactuar',
    from: 200,
    camera: { ...PLANT, dark: 0 },
  },
  despierta: {
    beats: 4,
    words: '…o se levanta.',
    on: 'demasiado-tarde',
    steps: 'esperar:1000 mover:a:900',
    from: 200,
    camera: { ...PLANT, dark: 1 },
  },
  bosque: { beats: 2, words: 'Tres tierras.', scene: 17.2 },
  reina: {
    beats: 3,
    on: 'reina-embiste-4',
    steps: '',
    from: 600,
    camera: { x: -70, y: -50, scale: 3.6, dark: 1 },
  },
  volcan: { beats: 2, scene: 19.2 },
  rescoldo: {
    beats: 3,
    on: 'rescoldo-placa',
    steps: 'apuntar:60:-10 usar:2 esperar:900 usar:3',
    from: 500,
    camera: { x: 75, y: -45, scale: 4, dark: 1 },
  },
  hielo: { beats: 2, scene: 20.9 },
  hambre: {
    beats: 3,
    on: 'hambre-ventisca',
    steps: '',
    from: 2400,
    camera: { x: 55, y: -40, scale: 4, dark: 1 },
  },
  granero: {
    beats: 3,
    words: 'Levanta un pueblo.',
    on: 'granero',
    steps: 'esperar:200 interactuar',
    from: 100,
    camera: { x: 610, y: 0, scale: 3.6, dark: 0 },
  },
  pueblo: { beats: 2, on: 'pueblo-en-pie', steps: '', from: 1500 },
  cantora: { beats: 2, on: 'nana', steps: '', from: 950, camera: { x: -112, y: -58, scale: 4.4, dark: 0 } },
  colina: { beats: 4, words: 'Las colinas no nacen.', ...WON, ends: 0.35 },
  llegan: { beats: 3, words: 'Llegan.', ...WON, ends: 3.35 },
  nombre: { beats: 4, words: 'De 1 a 4, en el navegador.', ...WON, ends: 5.6, named: true },
} satisfies Record<string, Shot>;
export type ShotName = keyof typeof SHOTS;
export const NAMES = Object.keys(SHOTS) as ShotName[];
export const shotOf = (name: ShotName): Shot => SHOTS[name];
export function shotNamed(text: string): ShotName {
  const name = NAMES.find((one) => one === text);
  if (!name) throw new Error(`no hay ningún plano "${text}". Están ${NAMES.join(', ')}`);
  return name;
}

export const secondsOf = ({ beats }: Pick<Told, 'beats'>): number => beats * BEAT;
/** Seconds of video that fit in one go, which must not keep the machine for more than a minute and a half. */
const IN_A_GO = { pictures: 13, sound: 24 };
/** The shots of each go. */
export function inGoes(names: readonly ShotName[], onlySound = false): ShotName[][] {
  const most = onlySound ? IN_A_GO.sound : IN_A_GO.pictures,
    goes: ShotName[][] = [];
  let left = 0;
  for (const name of names) {
    const long = secondsOf(SHOTS[name]);
    if (long > left) {
      goes.push([]);
      left = most;
    }
    goes.at(-1)!.push(name);
    left -= long;
  }
  return goes;
}
/** When each one starts in the video, in seconds. */
export function startOf(name: ShotName): number {
  return NAMES.slice(0, NAMES.indexOf(name)).reduce((sum, one) => sum + secondsOf(SHOTS[one]), 0);
}
export const LONG = NAMES.reduce((sum, name) => sum + secondsOf(SHOTS[name]), 0);

/** The heart that was heard under the first hill is heard again under the last one, half as fast. In seconds. */
export const BEATS = [startOf('llegan') + 2 * BEAT, startOf('nombre') + BEAT, startOf('nombre') + 3 * BEAT];

/**
 * What the loops play, and from when. They take a while to come in, so each change is asked for some beats before the cut
 * on which it has to be heard. With `won`, only the meadow.
 */
export const SCORE: readonly { at: number; scene: Scene }[] = [
  { at: 0, scene: 'won' },
  { at: startOf('planta') - 2 * BEAT, scene: 'day' },
  { at: startOf('dispara') - BEAT, scene: 'night' },
  { at: startOf('granero') - 2 * BEAT, scene: 'day' },
];
