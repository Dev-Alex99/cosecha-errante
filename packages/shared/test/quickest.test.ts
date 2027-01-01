import { describe, expect, it } from 'vitest';
import { reachAll, type Notes } from './quickest.ts';

const GAMES: Notes = { first: ['a'], second: ['a', 'b'], third: ['b', 'c'], fourth: ['c'], fifth: ['a', 'b', 'c'] };
const names = Object.keys(GAMES);
const reach = (wanted: string[], notes: Notes, now = GAMES) =>
  reachAll([names], wanted, notes, (name) => ({ seen: now[name], cost: 1 }));

describe('the games that reach everything', () => {
  it('are played in their order when nothing is known of them, and only until nothing is missing', () => {
    expect(reach(['a', 'b', 'c'], {})).toEqual({
      missing: [],
      played: ['first', 'second', 'third'],
      notes: { first: GAMES.first, second: GAMES.second, third: GAMES.third },
    });
  });

  it('are the next time only those that add something', () => {
    const { notes } = reach(['a', 'b', 'c'], {});
    expect(reach(['a', 'b', 'c'], notes).played).toEqual(['second', 'third']);
    expect(reach(['a', 'b', 'c'], GAMES).played).toEqual(['fifth']);
  });

  it('are looked for among the rest when the rules change, and that is noted down', () => {
    const now = { ...GAMES, fifth: ['a'] };
    const late = reach(['a', 'b', 'c'], GAMES, now);
    expect(late).toMatchObject({ missing: [], played: ['fifth', 'third'], notes: { fifth: ['a'] } });
    // Nobody had ever seen what is new.
    const wider = { ...now, fourth: ['c', 'new'] };
    const found = reach(['a', 'b', 'c', 'new'], late.notes, wider);
    expect(found.missing).toEqual([]);
    expect(reach(['a', 'b', 'c', 'new'], found.notes, wider).played.length).toBeLessThan(found.played.length);
  });

  it('are all played before saying that none goes through something, whatever the notes promise', () => {
    const notes = { ...GAMES, first: ['never'] };
    expect(reach(['a', 'never'], notes)).toMatchObject({ missing: ['never'], notes: GAMES });
    expect(reach(['a', 'never'], notes).played.toSorted()).toEqual(names.toSorted());
  });

  it('are of the list that has cost least, when nothing is known of them', () => {
    const lists = [
      ['long 1', 'long 2', 'long 3'],
      ['short 1', 'short 2', 'short 3', 'short 4'],
    ];
    const { played } = reachAll(lists, ['never'], {}, (name) => ({
      seen: [],
      cost: name.startsWith('long') ? 25 : 10,
    }));
    expect(played).toEqual(['long 1', 'short 1', 'short 2', 'short 3', 'long 2', 'short 4', 'long 3']);
  });
});
