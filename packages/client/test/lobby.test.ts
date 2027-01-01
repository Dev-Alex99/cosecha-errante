import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import type { RosterEntry } from '@ce/shared';
import { Opening, ROOM_WAITS, teamMate } from '../src/lobby.ts';
import { newsOfRoom } from '../src/room.ts';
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
    expect(new Opening().look(true, true, again)).toBe('grown');
    // The news of the room come one after another.
    expect([opening.look(false, true, again), opening.look(false, true, again)]).toEqual([null, null]);
    vi.advanceTimersByTime(ROOM_WAITS - 1);
    expect(opening.look(true, true, again)).toBe('grown');
    vi.advanceTimersByTime(ROOM_WAITS);
    expect(again).not.toHaveBeenCalled();
  });

  it('as a window if it takes too long, and so it stays until there is another one', () => {
    const opening = new Opening(),
      again = vi.fn<() => void>();
    opening.look(false, true, again);
    opening.look(false, true, again);
    vi.advanceTimersByTime(ROOM_WAITS);
    expect(again).toHaveBeenCalledOnce();
    expect(opening.look(false, true, again)).toBe('window');
    expect(opening.look(true, true, again)).toBe('window');
    opening.close();
    expect(opening.look(true, true, again)).toBe('grown');
    opening.close();
    // The next one waits as long as the first.
    expect(opening.look(false, true, again)).toBe(null);
    opening.close();
    vi.advanceTimersByTime(ROOM_WAITS);
    expect(again).toHaveBeenCalledOnce();
  });

  it('waits for what is chosen in it too, and what comes later goes under what sets off', () => {
    const opening = new Opening(),
      again = vi.fn<() => void>();
    expect(opening.look(true, false, again)).toBe(null);
    vi.advanceTimersByTime(ROOM_WAITS);
    expect(again).toHaveBeenCalledOnce();
    expect(opening.look(true, false, again)).toBe('late');
    // So it stays, or it would move under the mouse.
    expect(opening.look(true, true, again)).toBe('late');
    opening.close();
    expect(opening.look(true, false, again)).toBe(null);
    expect(opening.look(true, true, again)).toBe('grown');
  });
});
