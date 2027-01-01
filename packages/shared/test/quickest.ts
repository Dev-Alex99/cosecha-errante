/** What each game went through the last time, by its name. */
export type Notes = Readonly<Record<string, readonly string[]>>;

/**
 * Plays until nothing is missing, each time the game that went through most of it the last time. Notes that are no longer
 * true only cost time: when none of them promises anything, the lists take turns, and what is played is noted down again.
 * The turn is of the list that has cost least, so that one of long games does not take all the time of the others.
 */
export function reachAll(
  lists: readonly (readonly string[])[],
  wanted: readonly string[],
  notes: Notes,
  play: (name: string) => { seen: Iterable<string>; cost: number },
): { missing: string[]; played: string[]; notes: Notes } {
  const missing = new Set(wanted),
    left = lists.map((names) => ({ names: new Set(names), spent: 0 })),
    now: Record<string, readonly string[]> = {};
  const promises = (name: string): number => (notes[name] ?? []).filter((one) => missing.has(one)).length;
  while (missing.size > 0) {
    const turns = left
      .toSorted((a, b) => a.spent - b.spent)
      .flatMap((list) => [...list.names].map((name) => ({ name, list, promised: promises(name) })));
    if (turns.length === 0) break;
    const { name, list } = turns.reduce((best, turn) => (turn.promised > best.promised ? turn : best));
    list.names.delete(name);
    const { seen, cost } = play(name);
    list.spent += cost;
    now[name] = [...seen];
    for (const one of now[name]) missing.delete(one);
  }
  return { missing: [...missing], played: Object.keys(now), notes: { ...notes, ...now } };
}
