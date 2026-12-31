import type { Contents } from './copy.ts';
import type { Mutation } from './mutations.ts';
import type { Report, Result, Verdict } from './run.ts';

/** With what tells it apart from others, wherever its line is now. */
export type Keyed = Mutation & { key: string };

export interface Plan {
  /** What is not broken again. */
  kept: Result[];
  todo: Keyed[];
  /**
   * When only tests changed, those that did, and what was known of each thing to do: it still holds unless one of them
   * notices. Null when all the tests have to be asked.
   */
  onlyTests: { changed: Set<string>; before: Map<string, Verdict> } | null;
}

/** Where it is. Only good while the code is the same. */
export const placeOf = ({ file, start, text }: Mutation): string => `${file} ${start} ${text}`;

/** What needs no other look: somebody notices it, or it is no code. */
const SETTLED: ReadonlySet<Verdict['is']> = new Set(['noticed', 'rejected']);

/** A single report of the shares of several machines, all of them of the same code. */
export function joinReports(parts: Report[]): Report {
  const [{ contents }] = parts;
  if (parts.some((part) => part.contents.rest !== contents.rest)) throw new Error('las partes no son del mismo código');
  const browsed = parts.flatMap((part) => part.browsed ?? []);
  const sum = (values: number[]): number => values.reduce((total, n) => total + n, 0);
  return {
    results: parts.flatMap(({ results }) => results),
    untried: parts.flatMap(({ untried }) => untried),
    kept: sum(parts.map(({ kept }) => kept)),
    contents,
    browsed:
      browsed.length === 0
        ? null
        : { tried: sum(browsed.map(({ tried }) => tried)), of: sum(browsed.map(({ of }) => of)) },
    // They ran at once.
    seconds: Math.max(...parts.map(({ seconds }) => seconds)),
  };
}

/** What is left to do after the last time. */
export function resume(mutations: Keyed[], contents: Contents, last?: Report): Plan {
  if (!last) return { kept: [], todo: mutations, onlyTests: null };
  const before = new Map(last.results.map((result) => [placeOf(result), result.verdict]));
  const sameCode = last.contents.rest === contents.rest && mutations.every((mutation) => before.has(placeOf(mutation)));
  const id = sameCode ? placeOf : ({ key }: Keyed): string => key;
  // If two look the same and one of them is not settled, neither is.
  const open = new Set([
    ...(sameCode ? [] : last.untried),
    ...last.results.filter(({ verdict }) => !SETTLED.has(verdict.is)).map(id),
  ]);
  const settled = new Map(last.results.filter((r) => !open.has(id(r))).map((r) => [id(r), r]));
  const kept = mutations.flatMap((m) => {
    const result = settled.get(id(m));
    return result ? [{ ...result, ...m }] : [];
  });
  const { tests } = last.contents;
  const changed = new Set(Object.keys(contents.tests).filter((file) => contents.tests[file] !== tests[file]));
  return {
    kept,
    todo: mutations.filter((m) => !settled.has(id(m))),
    onlyTests: sameCode ? { changed, before } : null,
  };
}
