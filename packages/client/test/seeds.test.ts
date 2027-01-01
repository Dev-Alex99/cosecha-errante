import { describe, expect, it, vi } from 'vitest';
import {
  BOSSES as BOSS_LIST,
  BUILDINGS,
  Building,
  CROPS,
  Crop,
  EnemyKind,
  Phase,
  RUINS,
  Stage,
  USUAL_SEEDS,
  World,
  canAskFor,
  decodeSnapshot,
  encodeSnapshot,
  type RosterEntry,
  type RunState,
  type Seeds,
} from '@ce/shared';
import { seedsAhead } from '../src/coming.ts';
import { ENEMY_CARDS } from '../src/entities/index.ts';
import type { Icons } from '../src/icons.ts';
import { Cast } from '../src/render/cast.ts';
import type { FrameData } from '../src/render/moment.ts';
import { SeedChoice, Sown, leaving, seedsToChoose, whatIsLost } from '../src/seed-choice.ts';
import { Fake } from './fake.ts';
import './all-cards.ts';

vi.mock('../src/sound/audio.ts', () => ({ play() {} }));

const BOSSES = BOSS_LIST.map(({ kind }) => kind);
const those = (...names: string[]): RosterEntry[] => names.map((name, id) => ({ id, name, online: true }));

describe('qué semillas se llevan', () => {
  const sown = { ...RUINS, works: { [Building.Seedhouse]: { level: 1, given: [], relic: false } } };

  it('solo se elige con el semillero en pie, y no en un viaje empezado', () => {
    expect(seedsToChoose({ village: RUINS, resumes: false })).toEqual([]);
    expect(seedsToChoose({ village: sown, resumes: false })).toEqual([...USUAL_SEEDS, Crop.Onion]);
    expect(seedsToChoose({ village: sown, resumes: true })).toEqual([]);
  });

  it('un toque deja una en casa y sube la que estaba, y siempre son tres que el servidor acepta', () => {
    const all = seedsToChoose({ village: sown, resumes: false });
    expect(all.map((crop) => leaving(all, crop))).toEqual([
      [Crop.Onion, Crop.Chili, Crop.Pumpkin],
      [Crop.Corn, Crop.Onion, Crop.Pumpkin],
      [Crop.Corn, Crop.Chili, Crop.Onion],
      USUAL_SEEDS,
    ]);
    for (const crop of all) expect(canAskFor(leaving(all, crop), sown)).toBe(true);
  });

  it('lo que se puede elegir se descarga mientras no se juega, también al acabar, y en marcha solo lo que se lleva', () => {
    const run = { seeds: USUAL_SEEDS, village: sown };
    for (const phase of [Phase.Lobby, Phase.Won, Phase.Lost])
      expect(seedsAhead(run, phase)).toEqual([...USUAL_SEEDS, Crop.Onion]);
    expect(seedsAhead(run, Phase.Playing)).toEqual(USUAL_SEEDS);
    expect(seedsAhead({ ...run, village: RUINS }, Phase.Lobby)).toEqual(USUAL_SEEDS);
  });

  it('en los bancales se ve lo que se va a llevar, y sin nada que elegir, lo que hay', () => {
    const plots = decodeSnapshot(encodeSnapshot(new World(1))).plots,
      beds = new Sown();
    expect(beds.in(plots)).toBe(plots);
    beds.sow([Crop.Corn, Crop.Onion, Crop.Pumpkin]);
    const seen = beds.in(plots);
    expect(seen.map(({ crop }) => crop).slice(0, 4)).toEqual([Crop.Corn, Crop.Onion, Crop.Pumpkin, Crop.Corn]);
    expect(seen.every(({ stage }) => stage === Stage.Ripe)).toBe(true);
    expect(beds.in(plots), 'the same in each frame').toBe(seen);
    beds.sow([Crop.Corn, Crop.Chili, Crop.Onion]);
    expect(beds.in(plots)[2].crop, 'somebody changes their mind').toBe(Crop.Onion);
    beds.sow([]);
    expect(beds.in(plots)).toBe(plots);
  });

  it('en marcha, los bancales son los de verdad', () => {
    const w = new World(1);
    w.addPlayer(0);
    const cast = Object.create(Cast.prototype) as Cast,
      drawn: unknown[] = [],
      draws = { draw() {} };
    Object.assign(cast, { players: draws, enemies: draws, shots: draws, oneShots: draws, lying: draws });
    Object.assign(cast, {
      farm: { drawPlots: (_: unknown, beds: unknown) => void drawn.push(beds) },
      sown: new Sown(),
    });
    cast.sown!.sow([Crop.Corn, Crop.Onion, Crop.Pumpkin]);
    const draw = (): void => {
      const b = decodeSnapshot(encodeSnapshot(w));
      cast.draw({ b, plots: b.plots } as unknown as FrameData);
    };
    draw();
    w.start();
    draw();
    expect(drawn).toEqual([expect.arrayContaining([expect.objectContaining({ crop: Crop.Onion })]), undefined]);
  });

  /** What is chosen in the room, for whoever is `me`. */
  function room(me: number) {
    const difficulty = new Fake('fieldset'),
      boxes: Fake[] = [],
      asked: Seeds[] = [];
    Object.assign(difficulty, { before: (box: Fake) => void boxes.push(box) });
    vi.stubGlobal('document', { createElement: (tag: string) => new Fake(tag), querySelector: () => difficulty });
    const icons = { make: () => new Fake('canvas') } as unknown as Icons;
    const choice = new SeedChoice(icons, new Sown(), (seeds) => void asked.push(seeds));
    const show = (run: Partial<RunState> = {}): void =>
      choice.show(
        { seeds: USUAL_SEEDS, village: sown, resumes: false, leader: 0, ...run } as RunState,
        me,
        those('Ana', 'Bea'),
      );
    const [box] = boxes as unknown as HTMLFieldSetElement[];
    return { show, box, asked };
  }

  it('solo elige quien abrió la sala, y los demás leen quién', () => {
    const [ana, bea] = [0, 1].map((me) => {
      const { box, show } = room(me);
      show();
      return box;
    });
    expect([ana.disabled, bea.disabled]).toEqual([false, true]);
    expect(ana.textContent).toContain('toca la que se queda en casa');
    expect(bea.textContent).toContain('las elige Ana');
  });

  it('dice lo que se pierde, y qué no se podrá acabar en el pueblo mientras le quede algo que pedir', () => {
    expect(whatIsLost(Crop.Corn, sown)).toBe(
      'Sin maíz no hay ráfagas de granos, ni comida fácil para la bestia. Las obras que piden maíz esperan.',
    );
    expect(whatIsLost(Crop.Onion, sown)).toBe(
      'Sin cebolla no hay nube que los frene, ni llanto que riegue los bancales.',
    );
    const works = Object.entries(BUILDINGS).map(([id, { levels }]) => [
      id,
      { level: levels.length, given: [], relic: false },
    ]);
    expect(whatIsLost(Crop.Corn, { ...RUINS, works: Object.fromEntries(works) })).not.toContain('obras');
  });
});

it('lo que se dice de un jefe no nombra nunca un cultivo que se quedó en casa', () => {
  const all = Object.values(Crop);
  let said = 0;
  for (const home of all) {
    const seeds = leaving(all, home),
      name = CROPS[home].name.toLowerCase();
    for (const kind of BOSSES)
      for (const tip of Object.values(ENEMY_CARDS[kind].words!.tips)) {
        const text = typeof tip === 'function' ? tip(seeds) : tip;
        expect(text).not.toContain(name);
        expect(text).not.toContain(CROPS[home].weapon);
        said++;
      }
  }
  expect(said).toBeGreaterThan(40);
});

it('de la costra del Rescoldo se dice lo que la abre de lo que se lleva', () => {
  const tip = ENEMY_CARDS[EnemyKind.EmberColossus].words!.tips.walk as (seeds: Seeds) => string;
  const bounce = 'Las piedras rebotan en su costra: ';
  expect(tip(USUAL_SEEDS)).toBe(`${bounce}el chile la pone al rojo, y las plantas despiertas la pisotean`);
  expect(tip([Crop.Corn, Crop.Onion, Crop.Pumpkin])).toBe(
    `${bounce}el Llanto la ablanda, y las plantas despiertas la pisotean`,
  );
  expect(tip([Crop.Corn, Crop.Chili, Crop.Onion])).toBe(`${bounce}el chile la pone al rojo y el Llanto la ablanda`);
});

it('lo que le hace algo a un jefe se dice a quien lo lleva', () => {
  const says = (boss: EnemyKind, state: string, seeds: Seeds): string =>
    (ENEMY_CARDS[boss].words!.tips as unknown as Record<string, (seeds: Seeds) => string>)[state](seeds);
  const noChili: Seeds = [Crop.Corn, Crop.Onion, Crop.Pumpkin],
    noPumpkin: Seeds = [Crop.Corn, Crop.Chili, Crop.Onion];
  expect(says(EnemyKind.EmberColossus, 'glow', USUAL_SEEDS)).toBe('¡Al rojo! Una calabaza le arranca una placa entera');
  expect(says(EnemyKind.EmberColossus, 'glow', noPumpkin)).toBe(
    '¡Al rojo! Su costra ya no la protege: dispárale ahora',
  );
  const hides = 'Se esconde en la nieve: espérala junto a un farol encendido';
  expect(says(EnemyKind.WhiteHunger, 'stalk', USUAL_SEEDS)).toBe(`${hides}, o búscala con chile`);
  expect(says(EnemyKind.WhiteHunger, 'stalk', noChili)).toBe(hides);
  for (const [boss, state] of [
    [EnemyKind.WhiteHunger, 'inhale'],
    [EnemyKind.WhiteHunger, 'crave'],
    [EnemyKind.NestQueen, 'lay'],
  ] as const) {
    expect(says(boss, state, USUAL_SEEDS)).toContain('chile o calabaza');
    expect(says(boss, state, noChili)).toContain('calabaza');
    expect(says(boss, state, noPumpkin)).toContain('chile');
  }
});
