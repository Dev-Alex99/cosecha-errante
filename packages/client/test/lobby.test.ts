import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RosterEntry } from '@ce/shared';
import { Opening, ROOM_WAITS } from '../src/lobby.ts';
import { newsOfRoom } from '../src/room.ts';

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
