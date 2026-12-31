import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  Building,
  Crop,
  Phase,
  RUINS,
  Stage,
  USUAL_SEEDS,
  World,
  canAskFor,
  decodeSnapshot,
  encodeSnapshot,
  type RosterEntry,
} from '@ce/shared';
import { seedsAhead } from '../src/coming.ts';
import { Opening, ROOM_WAITS, teamMate } from '../src/lobby.ts';
import { newsOfRoom } from '../src/room.ts';
import { Sown, leaving, seedsToChoose } from '../src/seed-choice.ts';
import { Fake } from './fake.ts';

const those = (...names: string[]): RosterEntry[] =>
  names.map((name) => ({ id: 'ABCD'.indexOf(name[0]), name, online: true }));

it('de la sala se dice quién entra y quién se va, y nada de los que siguen', () => {
  const [ana, ...rest] = those('Ana', 'Bea', 'Ciro');
  expect(newsOfRoom([ana], [ana, ...rest])).toBe('Ha entrado Bea. Ha entrado Ciro.');
  expect(newsOfRoom([ana, ...rest], those('Ana', 'Ciro'))).toBe('Se ha ido Bea.');
  expect(newsOfRoom([ana, ...rest], those('Ana', 'Ciro', 'Dora'))).toBe('Se ha ido Bea. Ha entrado Dora.');
  // Somebody else in the same seat.
  expect(newsOfRoom(those('Ana', 'Bea'), those('Ana', 'Berta'))).toBe('Se ha ido Bea. Ha entrado Berta.');
  const away = rest.map((one) => ({ ...one, online: false }));
  expect(newsOfRoom([ana, ...rest], [ana, ...away])).toBe('');
});

it('de quien está volviendo se dice con una palabra que, si no cabe, se parte por donde debe', () => {
  vi.stubGlobal('document', { createElement: () => new Fake() });
  onTestFinished(() => void vi.unstubAllGlobals());
  const [ana] = those('Ana');
  expect(teamMate({ ...ana, online: false }, 1).textContent).toBe('Ana (reconec\u00ADtando)');
  expect(teamMate({ ...ana, online: false }, 0).textContent).toBe('Ana (tú)');
});

describe('how a room opens', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('as what grows out of the beast, also if that comes a little late', () => {
    const opening = new Opening(),
      again = vi.fn<() => void>();
    expect(new Opening().look(true, again)).toBe('grown');
    // The news of the room come one after another.
    expect([opening.look(false, again), opening.look(false, again)]).toEqual([null, null]);
    vi.advanceTimersByTime(ROOM_WAITS - 1);
    expect(opening.look(true, again)).toBe('grown');
    vi.advanceTimersByTime(ROOM_WAITS);
    expect(again).not.toHaveBeenCalled();
  });

  it('as a window if it takes too long, and so it stays until there is another one', () => {
    const opening = new Opening(),
      again = vi.fn<() => void>();
    opening.look(false, again);
    opening.look(false, again);
    vi.advanceTimersByTime(ROOM_WAITS);
    expect(again).toHaveBeenCalledOnce();
    expect(opening.look(false, again)).toBe('window');
    expect(opening.look(true, again)).toBe('window');
    opening.close();
    expect(opening.look(true, again)).toBe('grown');
    opening.close();
    // The next one waits as long as the first.
    expect(opening.look(false, again)).toBe(null);
    opening.close();
    vi.advanceTimersByTime(ROOM_WAITS);
    expect(again).toHaveBeenCalledOnce();
  });
});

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

  it('lo que se puede elegir se descarga antes de zarpar, y después solo lo que se lleva', () => {
    const run = { seeds: USUAL_SEEDS, village: sown };
    expect(seedsAhead(run, Phase.Lobby)).toEqual([...USUAL_SEEDS, Crop.Onion]);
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
});
