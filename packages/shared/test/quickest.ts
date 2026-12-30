/** What each game went through the last time, by its name. */
export type Notes = Readonly<Record<string, readonly string[]>>;

/**
 * Plays until nothing is missing, each time the game that went through most of it the last time. Notes that are no longer
 * true only cost time: when none of them promises anything, the rest are played in their order, and noted down again.
 */
export function reachAll(
  names: readonly string[],
  wanted: readonly string[],
  notes: Notes,
  play: (name: string) => Iterable<string>,
): { missing: string[]; played: string[]; notes: Notes } {
  const missing = new Set(wanted),
    left = new Set(names),
    now: Record<string, readonly string[]> = {};
  const promises = (name: string): number => (notes[name] ?? []).filter((one) => missing.has(one)).length;
  while (missing.size > 0 && left.size > 0) {
    const next = [...left].reduce((best, name) => (promises(name) > promises(best) ? name : best));
    left.delete(next);
    now[next] = [...play(next)];
    for (const one of now[next]) missing.delete(one);
  }
  return { missing: [...missing], played: Object.keys(now), notes: { ...notes, ...now } };
}
