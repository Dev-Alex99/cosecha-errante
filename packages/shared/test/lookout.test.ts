import { describe, expect, it } from 'vitest';
import {
  Biome,
  Building,
  Crop,
  DRAWN,
  DAY_TICKS,
  GameHost,
  Leg,
  NIGHT_TICKS,
  Phase,
  RUINS,
  RecordedHost,
  Replay,
  STOP,
  biomeOn,
  computeShell,
  handOver,
  parseCommand,
  readSaved,
  runState,
  savedOf,
  type BiomeId,
  type RunState,
  type Village,
} from '../src/index.ts';
import { readState } from '../src/hash.ts';
import { endStop } from './stop.ts';

const SEED = 7;
const { Forest, Ice, Volcano } = Biome;
const BUILT: Village = { ...RUINS, works: { [Building.Lookout]: { level: 1, given: [], relic: false } } };
/** Where the seed goes after the first village, and the other one. */
const NEXT = biomeOn(DRAWN, SEED, 1);
const OTHER: BiomeId = NEXT === Ice ? Volcano : Ice;

/** The beast has just lain down beside the village, and there is nothing to choose for the shell. */
function arrive(players = 1, village = BUILT, host = new GameHost(1, () => SEED)): GameHost {
  const w = host.world;
  w.setVillage(village);
  for (let i = 0; i < players; i++) host.join();
  host.command(0, { t: 'start' });
  comeDown(host);
  return host;
}
function comeDown(host: GameHost): void {
  const w = host.world;
  Object.assign(w, { leg: Leg.LastNight, night: true, clock: NIGHT_TICKS - 1, enemies: [], food: 60 });
  host.step();
  Object.assign(w, { clock: STOP.arrives - 1, choice: [] });
  host.step();
}
function goOn(host: GameHost): BiomeId {
  endStop(host.world);
  host.step();
  expect(host.world.leg).toBe(Leg.Road);
  return host.world.biome;
}
const says = (host: GameHost, id: number, road: BiomeId): void => host.command(id, { t: 'road', road });
/** What everybody knows after the next step: if it is told, all of them hear the same. */
function told(host: GameHost): RunState {
  const heard = [...host.step()!.values()],
    now = runState(host.world, 0);
  for (const { run } of heard) expect(run ?? now).toEqual(now);
  return now;
}

describe('where to go from the village', () => {
  it('is said with the first level of the lookout, and with nothing less', () => {
    expect(arrive(1, RUINS).world.shell().roads).toBe(0);
    const ruins = arrive(1, RUINS);
    says(ruins, 0, OTHER);
    expect(goOn(ruins)).toBe(NEXT);
    const host = arrive();
    says(host, 0, OTHER);
    expect(told(host)).toMatchObject({ roads: [NEXT, OTHER], lands: [Forest, OTHER, NEXT], ahead: OTHER });
    expect(goOn(host)).toBe(OTHER);
    // The one that was going to be there comes later: none is walked through twice.
    comeDown(host);
    expect(told(host)).toMatchObject({ roads: [], lands: [Forest, OTHER, NEXT], ahead: NEXT });
    says(host, 0, OTHER);
    expect(goOn(host)).toBe(NEXT);
  });

  it('can be said as soon as the building is finished there', () => {
    const { Corn, Chili, Pumpkin } = Crop;
    let village: Village = { ...RUINS, relics: [Forest] };
    for (const crop of [null, Corn, Corn, Corn, Corn, Chili, Chili, Chili])
      village = handOver(village, Building.Lookout, crop);
    const host = arrive(1, RUINS);
    host.world.village = village;
    expect(told(host).roads).toEqual([]);
    host.world.village = handOver(village, Building.Lookout, Pumpkin);
    expect(told(host).roads).toEqual([NEXT, OTHER]);
  });

  it.each([
    ['nobody says anything', [], NEXT],
    ['most of them agree', [OTHER, OTHER, NEXT], OTHER],
    ['most of them want what was next', [OTHER, NEXT, NEXT], NEXT],
    ['one of them speaks for all', [OTHER], OTHER],
    ['there are as many for each', [OTHER, OTHER, NEXT, NEXT], NEXT],
  ])('when %s', (_, roads, goes) => {
    const host = arrive(4);
    roads.forEach((road, id) => says(host, id, road));
    expect(host.world.players.get(0)?.road).toBe(roads[0] ?? null);
    expect(goOn(host)).toBe(goes);
  });

  it('everybody is told who wants what, and can change it until the beast stands up', () => {
    const host = arrive(3);
    const wants = (): unknown[] => told(host).players.map(({ road }) => road);
    says(host, 0, OTHER);
    host.step();
    says(host, 2, NEXT);
    expect([...host.step()!.values()].map(({ run }) => run?.players[2].road)).toEqual([NEXT, NEXT, NEXT]);
    expect(wants()).toEqual([OTHER, null, NEXT]);
    says(host, 0, NEXT);
    says(host, 1, OTHER);
    says(host, 2, OTHER);
    expect(wants()).toEqual([NEXT, OTHER, OTHER]);
    host.world.clock = DAY_TICKS - 2;
    host.step();
    expect(host.world.leg).toBe(Leg.Village);
    says(host, 0, OTHER);
    says(host, 1, NEXT);
    says(host, 2, NEXT);
    host.step();
    expect(host.world).toMatchObject({ leg: Leg.Road, biome: NEXT });
    expect(wants()).toEqual([null, null, null]);
  });

  it('whoever is not there does not count, and counts again if they come back', () => {
    const host = arrive(3);
    says(host, 0, OTHER);
    says(host, 1, OTHER);
    says(host, 2, NEXT);
    host.setAbsent(0, true);
    host.setAbsent(1, true);
    expect(told(host)).toMatchObject({ ahead: NEXT, players: [{ road: null }, { road: null }, { road: NEXT }] });
    host.setAbsent(0, false);
    // One for each: what was next.
    expect(told(host).ahead).toBe(NEXT);
    host.setAbsent(1, false);
    expect(told(host).ahead).toBe(OTHER);
  });

  it('whoever comes in halfway says it too, and has said nothing yet', () => {
    const host = arrive(2);
    says(host, 0, NEXT);
    says(host, 1, OTHER);
    host.leave(1);
    expect(host.join(1)).toBe(1);
    expect(told(host)).toMatchObject({ roads: [NEXT, OTHER], ahead: NEXT, players: [{ road: NEXT }, { road: null }] });
  });

  it('nothing counts out of time, nor for a place where it cannot go', () => {
    const host = new GameHost(1, () => SEED);
    says(host, 0, OTHER);
    arrive(1, BUILT, host);
    says(host, 0, Forest);
    expect(host.world.players.get(0)?.road).toBeNull();
    goOn(host);
    says(host, 0, OTHER);
    expect(host.world.players.get(0)?.road).toBeNull();
    comeDown(host);
    expect(goOn(host)).toBe(OTHER);
  });

  it('with the whole journey in one land there is nothing to say', () => {
    const host = new GameHost(1, () => SEED);
    host.world.setRoute(Ice);
    expect(told(arrive(1, BUILT, host))).toMatchObject({ roads: [], lands: [Ice, Ice, Ice] });
    expect(goOn(host)).toBe(Ice);
  });

  it('only a land of the game can be read', () => {
    const read = (road: unknown): unknown => parseCommand(JSON.stringify({ t: 'road', road }));
    expect(read(Ice)).toEqual({ t: 'road', road: Ice });
    for (const road of [99, '1', null, undefined]) expect(read(road)).toBeNull();
  });
});

describe('what was chosen', () => {
  it('is still so when the journey goes on another day, also if it was kept before there was a lookout', () => {
    const host = arrive(1);
    says(host, 0, OTHER);
    goOn(host);
    comeDown(host);
    const saved = JSON.parse(JSON.stringify(savedOf(host.world))) as { journey: { turn?: unknown } };
    const resume = (): GameHost => {
      const next = new GameHost(1, () => 99, readSaved(saved)!);
      next.join(0);
      return next;
    };
    expect(told(resume()).lands).toEqual([Forest, OTHER, NEXT]);
    saved.journey.turn = 99;
    expect(readSaved(saved)?.journey ?? null).toBeNull();
    delete saved.journey.turn;
    expect(told(resume()).lands).toEqual([Forest, NEXT, OTHER]);
  });

  it('is said again in the lobby, if the journey waits at the first village', () => {
    const host = new GameHost(1, () => 99, savedOf(arrive().world));
    host.join(0);
    expect(host.world.phase).toBe(Phase.Lobby);
    says(host, 0, OTHER);
    expect(told(host).ahead).toBe(OTHER);
  });

  it('is in the recording of the game', () => {
    const host = new RecordedHost(1, () => 99, savedOf(arrive().world));
    for (let i = 0; i < 2; i++) host.join(i);
    host.command(0, { t: 'start' });
    says(host, 0, NEXT);
    says(host, 1, OTHER);
    says(host, 0, OTHER);
    while (host.world.leg === Leg.Village) host.step();
    const replay = new Replay(host.recording!);
    while (replay.next());
    expect([replay.world.biome, host.world.biome]).toEqual([OTHER, OTHER]);
    expect(readState(replay.world)).toEqual(readState(host.world));
  });
});

it('the lookout gives nothing else: the beast and the team are as strong as without it', () => {
  expect({ ...computeShell([], BUILT), roads: 0 }).toEqual(computeShell([], RUINS));
});
