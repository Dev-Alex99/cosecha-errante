import { describe, expect, it } from 'vitest';
import { ENEMY_CARDS } from '../src/entities/index.ts';
import type { SoundName } from '../src/sound/sounds.ts';
import { MADE_OF_STONE } from '../src/sound/mountain.ts';
import { OF_CRAFTS } from '../src/sound/crafts.ts';
import { OF_THE_GUESTS } from '../src/sound/guests.ts';
import { OF_SHELL } from '../src/sound/shell.ts';
import { OF_THE_HUNGER } from '../src/sound/hunger.ts';
import { OF_HER_FURY, OF_HER_RETURN } from '../src/sound/fury.ts';
import { OF_THE_QUEEN } from '../src/sound/queen.ts';
import type { Recipes } from '../src/sound/recipe.ts';
import { OF_THE_RESCOLDO } from '../src/sound/rescoldo.ts';
import { OF_THE_VILLAGE } from '../src/sound/village.ts';
import { FALLS } from '../src/entities/raising.ts';
import { OF_ONION } from '../src/sound/onion.ts';
import { OF_TWILIGHT } from '../src/sound/twilight.ts';
import { OF_WAKING } from '../src/sound/waking.ts';
import { MADE_OF_WOOD } from '../src/sound/wood.ts';
import { DASH, DT, ENEMIES, EnemyKind, TICK_RATE } from '@ce/shared';
import { Voices } from '../src/sound/voices.ts';
import { RECIPES, SYNTH, plan } from '../src/sound/synth.ts';
import './all-cards.ts';

/** With those of the onion, which only whoever carries it asks for. */
const HERE: Recipes = { ...RECIPES, ...OF_ONION };
const ALL = Object.keys(HERE) as SoundName[];

it('cada toma tiene su sitio en el archivo, y ninguna se oye al final de otra', () => {
  const { sounds, seconds } = plan(ALL, SYNTH, HERE);
  let end = 0;
  for (const [name, { takes: many, seconds: long }] of Object.entries(HERE)) {
    const { pack, takes } = sounds[name as keyof typeof sounds]!;
    expect(pack).toBe(SYNTH);
    expect(takes).toHaveLength(many);
    for (const [from, lasts] of takes) {
      expect(from).toBeGreaterThanOrEqual(end === 0 ? 0 : end + 0.019);
      expect(lasts).toBe(long);
      end = from + lasts;
    }
  }
  expect(seconds).toBeGreaterThanOrEqual(end);
});

it('solo ocupan sitio los que se piden', () => {
  const { sounds, seconds } = plan(['hit', 'victory'], 'otro');
  expect(Object.keys(sounds)).toEqual(['hit']);
  expect(sounds.hit).toMatchObject({ pack: 'otro' });
  expect(seconds).toBeLessThan(plan(ALL, SYNTH, HERE).seconds / 4);
});

it('siguen todos los que el juego ya tenía', () => {
  const before = ALL.filter(
    (name) =>
      ![MADE_OF_WOOD, MADE_OF_STONE, OF_WAKING, OF_SHELL, OF_ONION, OF_CRAFTS, OF_TWILIGHT, OF_THE_GUESTS].some(
        (made) => name in made,
      ),
  );
  const had = `shoot burst flame boom hit kill plant water harvest pickup feed awakenCorn awakenChili awakenPumpkin hurt
    down revive heart slam eaten dash night dawn hitPlant burn bounce nestBreak`;
  expect(before.toSorted()).toEqual(had.split(/\s+/).toSorted());
});

it('lo que es de todos se oye igual en cualquier sitio, y una melodía no se desafina', () => {
  const { sounds } = plan(ALL, SYNTH, HERE);
  for (const name of ['heart', 'night', 'dawn'] as const)
    expect(sounds[name]).toMatchObject({ distance: null, group: 'warnings', priority: 5, ducks: 'hard' });
  // Neither does it matter where whoever plays is for what the beast says.
  for (const name of ['alarm', 'heartLow'] as const)
    expect(sounds[name]).toMatchObject({ distance: null, group: 'warnings', priority: 5, voices: 1 });
  for (const name of ['beastSnort', 'beastRumble', 'beastPain', 'beastRun'] as const)
    expect(sounds[name]).toMatchObject({ distance: null, voices: 1 });
  expect(sounds.beastHeal).toMatchObject({ distance: null });
  for (const name of [
    'harvest',
    'revive',
    'night',
    'dawn',
    'ripe',
    'help',
    'join',
    'leave',
    'heartLow',
    'beastHeal',
  ] as const) {
    expect(sounds[name]!.takes).toHaveLength(1);
    expect(sounds[name]!.pitch).toBe(0);
  }
});

it('lo del paso es de todos, y una oleada se oye del lado del que viene', () => {
  const { sounds } = plan(ALL, SYNTH, HERE);
  for (const name of ['nearPass', 'arrivePass', 'lastNight'] as const)
    expect(sounds[name]).toMatchObject({ distance: null, voices: 1, pitch: 0 });
  // Nothing covers the two that change the game.
  for (const name of ['arrivePass', 'lastNight'] as const)
    expect(sounds[name]).toMatchObject({ priority: 5, ducks: 'hard' });
  expect(sounds.assault!.distance).not.toBeNull();
  // Two sides at once are heard, and six are not six times as loud.
  const voices = new Voices();
  const refused = [0, 1, 2, 3, 4, 5].map(() => voices.ask('assault', sounds.assault!, 1)!.refused);
  expect(refused.filter((why) => why === null).length).toBeLessThanOrEqual(2);
});

it('dar varios seguidos suena cada vez', () => {
  const { sounds } = plan(ALL, SYNTH, HERE);
  for (const name of ['feedChili', 'feedPumpkin', 'beastHeal'] as const) {
    const voices = new Voices();
    const refused = [0, 1, 2, 3, 4].map((i) => voices.ask(name, sounds[name]!, 1 + i * 0.4)!.refused);
    expect({ name, refused }).toEqual({ name, refused: [null, null, null, null, null] });
  }
});

it('el salto de la langosta suena justo lo que tarda en llegar', () => {
  expect(RECIPES.locustWarn!.seconds).toBeCloseTo(ENEMIES[EnemyKind.Locust].states.warn.ticks! * DT);
});

const QUEENS: Recipes = { ...OF_THE_QUEEN, ...OF_HER_FURY, ...OF_HER_RETURN };
/** What her longest charge takes, which is the only thing that a boss does with a sound and without a length. */
const CHARGES = (DASH.most / DASH.speed) * TICK_RATE;

describe.each([
  ['la Reina', EnemyKind.NestQueen, QUEENS, ['queenClimb', 'queenDive', 'queenDeath', 'queenShed', 'queenFlees']],
  [
    'la Reina de la última noche',
    EnemyKind.LastQueen,
    QUEENS,
    ['queenAimAgain', 'queenRages', 'forestGrows', 'sunShuts'],
  ],
  ['el Rescoldo', EnemyKind.EmberColossus, OF_THE_RESCOLDO as Recipes, ['emberClimb', 'emberGape', 'emberDeath']],
  ['el Hambre Blanca', EnemyKind.WhiteHunger, OF_THE_HUNGER as Recipes, ['hungerClimb', 'hungerBared', 'hungerDeath']],
] as const)('lo que suena de %s', (_, kind, made, everywhere) => {
  const { sounds } = plan(Object.keys(made) as SoundName[], SYNTH, made);

  it('dura lo que su estado, y sus avisos, ni más ni menos', () => {
    const { clips, sounds: cues } = ENEMY_CARDS[kind];
    const states = ENEMIES[kind].states as Record<string, { ticks?: number }>;
    for (const [state, cue] of Object.entries<string>(cues)) {
      if (cue === 'silent' || cue === 'missing') continue;
      const { ticks = CHARGES } = states[state],
        sound = sounds[cue as SoundName]!;
      const [[, seconds]] = sound.takes;
      expect({ state, fits: seconds <= ticks * DT + 1e-9 }).toEqual({ state, fits: true });
      const { pace } = clips[state as keyof typeof clips];
      // What warns of a blow is heard until it lands.
      if (pace !== 'toBlow') continue;
      expect({ state, seconds }).toEqual({ state, seconds: expect.closeTo(ticks * DT) });
      expect(sound).toMatchObject({ group: 'warnings', priority: 5, takes: { length: 1 } });
    }
  });

  // A voice that is lost at the other side of the shell says nothing.
  it('se oye desde cualquier sitio cuando dice dónde está o qué le pasa', () => {
    for (const name of everywhere)
      expect(sounds[name]!.distance === null || sounds[name]!.distance!.half > 200).toBe(true);
  });
});

it('la lira de una obra terminada suena cuando cae su última pieza', () => {
  const plucked: number[] = [],
    nothing = (): void => {};
  OF_THE_VILLAGE.built.write({
    tone: nothing,
    hiss: nothing,
    knock: nothing,
    pluck: (_, __, ___, at = 0) => plucked.push(at),
  });
  expect(Math.abs(Math.min(...plucked) - FALLS.finale)).toBeLessThan(0.1);
});
