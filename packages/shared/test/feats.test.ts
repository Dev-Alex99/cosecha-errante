import { describe, expect, it, onTestFinished } from 'vitest';
import {
  BUILDINGS,
  Boss,
  Btn,
  Building,
  Crop,
  Feat,
  LAST_NIGHT,
  Leg,
  NIGHT_TICKS,
  Phase,
  RUINS,
  STRETCHES,
  World,
  handOver,
  isVillage,
  mendVillage,
  readSaved,
  savedOf,
  type CropKind,
  type DayTale,
  type Village,
  type Works,
} from '../src/index.ts';
import { featsOf, remember } from '../src/feats.ts';

const day = (o: Partial<DayTale> = {}): DayTale => ({
  day: 1,
  stretch: 0,
  harvested: 10,
  saved: 5,
  awakened: 1,
  falls: 1,
  shot: 0,
  fed: 0,
  given: 0,
  killed: 0,
  harm: [],
  fell: [],
  built: [],
  ...o,
});
const of = (days: DayTale[], stretch = 0, won = false) => featsOf({ days }, stretch, won);

describe('lo que se recuerda del grupo', () => {
  it('una etapa cualquiera no deja nada, y cada jefe, lo suyo', () => {
    expect(of([day()])).toEqual([]);
    const each = [Boss.NestQueen, Boss.EmberColossus, Boss.WhiteHunger].map((boss) => of([day({ fell: [boss] })]));
    expect(each).toEqual([[Feat.Queen], [Feat.Ember], [Feat.Hunger]]);
  });

  it('una etapa entera sin que despierte nada, si se ha cultivado; sin plantar no cuenta', () => {
    expect(of([day({ awakened: 0 }), day({ day: 2, awakened: 0 })])).toEqual([Feat.Asleep]);
    expect(of([day({ awakened: 0 }), day({ day: 2 })])).toEqual([]);
    expect(of([day({ awakened: 0, harvested: 6, saved: 5 })])).toEqual([]);
    expect(of([day({ awakened: 0, harvested: 7, saved: 5 })])).toEqual([Feat.Asleep]);
  });

  it('una etapa entera sin que caiga nadie; de un viaje de antes de contarlo no se sabe', () => {
    expect(of([day({ falls: 0 })])).toEqual([Feat.Standing]);
    const { falls: _, ...before } = day();
    expect(of([before, day({ falls: 0, day: 2 })])).toEqual([]);
    // What happened in another stretch does not count.
    expect(of([day(), day({ day: 2, stretch: 1, falls: 0 })], 1)).toEqual([Feat.Standing]);
    expect(of([day({ falls: 0 })], 1)).toEqual([]);
  });

  it('las inquietas cosechadas se suman en todo el viaje, y acabarlo es otra', () => {
    const many = [day({ saved: 20 }), day({ day: 2, stretch: 1, saved: 19 })];
    expect(of(many, 1)).toEqual([]);
    expect(of([...many, day({ day: 3, stretch: 1, saved: 1 })], 1)).toEqual([Feat.Late]);
    expect(of([day()], 0, true)).toEqual([Feat.Journey]);
  });

  it('cada una se recuerda una vez, y lo que se construye no las borra', () => {
    const village = remember(RUINS, [Feat.Journey, Feat.Queen, Feat.Queen]);
    expect(village.feats).toEqual([Feat.Queen, Feat.Journey]);
    expect(remember(village, [Feat.Queen])).toBe(village);
    expect(handOver(village, Building.Granary, Crop.Corn).feats).toEqual(village.feats);
    expect(remember(RUINS, [])).toBe(RUINS);
  });

  it('todo el pueblo en pie solo lo es cuando no queda ninguna ruina', () => {
    const works = Object.fromEntries(
      Object.entries(BUILDINGS).map(([id, { levels }]) => [id, { level: levels.length, given: [], relic: false }]),
    );
    const all = Object.values(BUILDINGS).every(({ levels }) => levels.length > 0);
    expect(remember({ ...RUINS, works }, []).feats).toEqual(all ? [Feat.Whole] : undefined);
    const { [Building.Granary]: _, ...rest } = works;
    expect(remember({ ...RUINS, works: rest }, []).feats).toBeUndefined();
  });
});

/** The last tick of the last night, with everybody as they were. */
function dawn(stretch: number, leg: Leg): World {
  const w = new World(3);
  w.addPlayer(0);
  w.start();
  Object.assign(w, { stretch, leg, night: true, enemies: [], food: 60, clock: NIGHT_TICKS - 1 });
  for (let i = 0; i < LAST_NIGHT.sunrise.from && w.leg === leg && w.phase === Phase.Playing; i++) w.step();
  return w;
}

it('al sobrevivir a una etapa quedan en el pueblo, y siguen ahí otro día', () => {
  const w = dawn(0, Leg.LastNight);
  expect(w.leg).toBe(Leg.Descent);
  expect(w.village.feats).toEqual([Feat.Standing]);
  const saved = JSON.parse(JSON.stringify(savedOf(w))) as unknown;
  expect(readSaved(saved)!.village.feats).toEqual([Feat.Standing]);
  const won = dawn(STRETCHES - 1, Leg.Return);
  expect(won.phase).toBe(Phase.Won);
  expect(won.village.feats).toEqual(expect.arrayContaining([Feat.Journey]));
});

it('la entrega que acaba lo último del pueblo se recuerda en el acto', () => {
  const { levels } = BUILDINGS[Building.Inn],
    works: Record<number, Works> = {};
  for (const [id, def] of Object.entries(BUILDINGS)) {
    // Of those that nobody can rebuild yet, as if it could be done.
    if (def.levels.length === 0) {
      const ruined = def.levels;
      Object.assign(def, { levels });
      onTestFinished(() => void Object.assign(def, { levels: ruined }));
    }
    works[Number(id)] = { level: def.levels.length, given: [], relic: false };
  }
  let village: Village = {
    ...RUINS,
    works: { ...works, [Building.Inn]: { level: levels.length - 1, given: [], relic: true } },
  };
  const units = Object.entries(levels.at(-1)!.needs).flatMap(([crop, n]) => Array<number>(n).fill(Number(crop)));
  const last = units.pop() as CropKind;
  for (const crop of units) village = handOver(village, Building.Inn, crop as CropKind);

  const w = new World(3);
  w.addPlayer(0);
  w.setVillage(village);
  w.start();
  Object.assign(w, { leg: Leg.Village, enemies: [] });
  w.stock[last] = 1;
  Object.assign(w.players.get(0)!.mover, BUILDINGS[Building.Inn].at);
  expect(w.village.feats).toBeUndefined();
  w.applyInput(0, { seq: 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: Btn.Interact, crop: last });
  expect(w.village.feats).toEqual([Feat.Whole]);
});

it('caerse se apunta sin decir quién ha sido', () => {
  const w = new World(3);
  for (const id of [0, 1]) w.addPlayer(id);
  w.start();
  w.hurtPlayer(w.players.get(1)!, 999);
  expect(w.chronicle().today(w).falls).toBe(1);
});

it('los pueblos de antes no las tienen, y lo que no se conoce se deja fuera', () => {
  expect(isVillage(RUINS)).toBe(true);
  expect(mendVillage(RUINS)).toEqual(RUINS);
  const kept = { ...RUINS, feats: [Feat.Queen, 99, Feat.Queen] } as unknown as Village;
  expect(isVillage(kept)).toBe(false);
  expect(mendVillage(kept)!.feats).toEqual([Feat.Queen]);
  for (const feats of [[99], [Feat.Queen, Feat.Queen]]) expect(isVillage({ ...RUINS, feats })).toBe(false);
  expect(mendVillage({ ...RUINS, feats: 'all' })).toBeNull();
});
