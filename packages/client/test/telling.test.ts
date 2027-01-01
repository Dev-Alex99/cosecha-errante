import { describe, expect, it } from 'vitest';
import { Biome, Boss, Building, Leg, RUINS, type Culprit, type DayTale, type DeedName, type Tale } from '@ce/shared';
import { choicesOf, harvestOf, praiseOf, staysOf, storyOf, waitsFor, type Telling } from '../src/telling.ts';

const day = (more: Partial<DayTale> = {}): DayTale => ({
  day: 1,
  stretch: 0,
  harvested: 0,
  saved: 0,
  awakened: 0,
  shot: 0,
  fed: 0,
  given: 0,
  killed: 0,
  harm: [],
  fell: [],
  built: [],
  ...more,
});
const player = (id: number, deeds: Partial<Record<DeedName, number>> = {}): Tale['players'][number] => ({
  id,
  deeds: { raised: 0, saved: 0, fed: 0, given: 0, shot: 0, watered: 0, harvested: 0, planted: 0, ...deeds },
  gone: false,
});
const tale = (more: Partial<Tale> = {}): Tale => ({ days: [day()], ran: 0, healed: 0, players: [player(0)], ...more });
const telling = (more: Partial<Telling> = {}): Telling => ({
  tale: tale(),
  won: false,
  solo: true,
  at: { day: 5, night: true, leg: Leg.Road },
  run: { lands: [Biome.Forest, Biome.Ice, Biome.Volcano], stretch: 1, village: RUINS },
  ...more,
});
const hurtBy = (by: Culprit, night = true): Tale =>
  tale({ days: [day({ day: 4, harm: [{ by, night, life: 9 }] }), day({ day: 5 })] });

describe('lo que pasó', () => {
  it.each([
    ['hunger', 'el hambre'],
    ['alone', 'levantarte sin ayuda'],
    ['parasites', 'los parásitos'],
    ['plants', 'las plantas despiertas'],
    [Boss.NestQueen, 'la Reina'],
    [Boss.EmberColossus, 'el Rescoldo'],
    [Boss.WhiteHunger, 'el Hambre Blanca'],
    [Boss.LastQueen, 'la Reina, al volver'],
  ] as const)('dice que fue %s, y cuándo', (by, name) => {
    expect(storyOf(telling({ tale: hurtBy(by) }))).toEqual([
      'Cayó la noche 5: Tierras heladas, etapa 2 de 3.',
      `Lo que más vida le quitó: ${name}, sobre todo la noche 4.`,
    ]);
  });

  it('a varios les habla de todos, y de día dice el día', () => {
    expect(storyOf(telling({ solo: false, tale: hurtBy('alone', false) }))[1]).toBe(
      'Lo que más vida le quitó: levantarse sin ayuda, sobre todo el día 4.',
    );
  });

  it('en la noche en que vuelve la Reina, dice lo cerca que estaba', () => {
    expect(storyOf(telling({ at: { day: 9, night: true, leg: Leg.Return } }))).toEqual([
      'Cayó la noche 9: a un paso del amanecer.',
    ]);
  });

  it('al ganar dice lo más duro, o que nada llegó al corazón', () => {
    expect(storyOf(telling({ won: true, tale: hurtBy(Boss.LastQueen) }))).toEqual([
      'Cruzaste las tres tierras con la bestia en pie.',
      'Lo más duro: la Reina, al volver, la noche 4.',
    ]);
    expect(storyOf(telling({ won: true, solo: false }))).toEqual([
      'Cruzaron las tres tierras con la bestia en pie.',
      'Nada llegó a su corazón.',
    ]);
  });
});

describe('lo que decidieron', () => {
  it('cada tierra cuenta lo suyo, y una sin nada no dice nada', () => {
    const days = [
      day({ harvested: 3, saved: 2, awakened: 1 }),
      day({ harvested: 4 }),
      day({ stretch: 1, harvested: 1 }),
      day({ stretch: 2, awakened: 2 }),
    ];
    expect([0, 1, 2, 3].map((stretch) => harvestOf({ days }, stretch))).toEqual([
      ['9 cosechas', '1 despertó'],
      ['1 cosecha', 'ninguna despertó'],
      ['0 cosechas', '2 despertaron'],
      [],
    ]);
  });

  it('suma los días, y dice lo que provocó solo si provocó algo', () => {
    const days = [day({ shot: 1, fed: 4, killed: 1 }), day({ fed: 3 })];
    expect(choicesOf(tale({ days }))).toEqual({
      decided: '1 disparado, 7 para la bestia',
      did: '',
      killed: '1 enemigo menos',
    });
    expect(choicesOf(tale({ days, ran: 12 })).did).toBe('Con eso corrió 12 s');
    expect(choicesOf(tale({ days, ran: 12, healed: 5 })).did).toBe('Con eso corrió 12 s y recobró 5 de vida');
  });
});

describe('lo que queda en el pueblo', () => {
  const village = (level: number, given: number[], relic = false): Telling['run']['village'] => ({
    v: 1,
    relics: [],
    works: { [Building.Granary]: { level, given, relic } },
  });
  const stays = (one: Telling['run']['village'], stretch = 1): string[] =>
    staysOf(telling({ run: { ...telling().run, stretch, village: one } }));

  it('quien aún no ha llegado sabe que le espera', () => {
    expect(stays(RUINS, 0)).toEqual(['todavía te espera']);
    expect(waitsFor(false)).toBe('todavía los espera');
  });

  it('a quien cae en el propio pueblo no le espera, aunque no haya entregado nada', () => {
    const { run, at } = telling();
    const said = staysOf(telling({ run: { ...run, stretch: 0 }, at: { ...at, leg: Leg.Village } }));
    expect(said[0]).toBe('Granero en ruinas');
    expect(said[1]).toMatch(/^Faltan \d+ cosechas para levantarlo$/);
  });

  it('dice lo levantado y lo que falta, y lo que falta baja con cada entrega', () => {
    const left = (one: Telling['run']['village']): number => Number(/\d+/.exec(stays(one)[1])![0]);
    expect(stays(village(0, [1, 0, 0]))[0]).toBe('Granero en ruinas');
    expect(stays(village(0, [1, 0, 0]))[1]).toMatch(/^Faltan \d+ cosechas para levantarlo$/);
    expect(stays(village(1, []))[0]).toBe('Granero 1, para siempre');
    expect(stays(village(1, []))[1]).toMatch(/^Faltan \d+ cosechas para el 2$/);
    expect(left(village(0, [1, 0, 0])) - left(village(0, [3, 0, 0]))).toBe(2);
  });

  it('ya no le espera a quien llegó, ni a quien algo dejó allí en otro viaje', () => {
    expect(stays(RUINS, 1)[0]).toBe('Granero en ruinas');
    expect(stays(village(0, [1, 0, 0]), 0)[0]).toBe('Granero en ruinas');
    expect(stays(village(0, [0, 0, 0], true), 0)[0]).toBe('Granero en ruinas');
    expect(stays(village(1, []), 0)[0]).toBe('Granero 1, para siempre');
    expect(stays(village(0, [0, 0, 0]), 0)).toEqual(['todavía te espera']);
  });

  it('de una sola cosecha dice que falta', () => {
    expect(stays(village(0, [3, 2, 0]))[1]).toBe('Falta 1 cosecha para levantarlo');
  });

  it('con todas las cosechas, falta la reliquia', () => {
    expect(stays(village(0, [999, 999, 999]))[1]).toBe('Falta la reliquia de un jefe para levantarlo');
  });

  it('con una obra entera sigue diciendo que se queda, y nombra la siguiente; con todas, no falta nada', () => {
    const [said, next] = stays(village(3, []));
    expect(said).toBe('Granero 3, para siempre');
    expect(next).toMatch(/^Semillero: faltan \d+ cosechas$/);
    const all: Telling['run']['village'] = {
      ...village(3, []),
      works: {
        [Building.Granary]: { level: 3, given: [], relic: false },
        [Building.Inn]: { level: 2, given: [], relic: false },
        [Building.Seedhouse]: { level: 1, given: [], relic: false },
        [Building.Lookout]: { level: 1, given: [], relic: false },
        [Building.Workshop]: { level: 2, given: [], relic: false },
      },
    };
    expect(stays(all)).toEqual(['Granero 3, Semillero 1, Taller 2, Posada 2 y Mirador 1, para siempre']);
  });
});

it('de cada uno dice algo bueno y distinto, y solo, a nadie', () => {
  const players = [player(0, { fed: 1 }), player(1, { raised: 2, fed: 1 }), player(2)];
  expect(praiseOf(tale({ players }))).toEqual(
    new Map([
      [0, 'dio de comer a la bestia 1 vez'],
      [1, 'levantó a los demás 2 veces'],
      [2, 'acompañó a la bestia hasta el final'],
    ]),
  );
  expect(praiseOf(tale({ players: [player(0, { fed: 9 })] })).size).toBe(0);
});
