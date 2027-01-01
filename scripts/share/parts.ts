import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// One command that runs on several machines: each one does its part and leaves it in a folder, and the same command, with
// all those folders in one place, says what a single machine would have said.

export interface Part {
  n: number;
  of: number;
}

/** What a part says of itself, once it has done all of it. */
interface Label<T> extends Part {
  about: T;
}
const LABEL = 'parte.json';

/** Two figures in `--parte`. */
export const MOST_PARTS = 99;

/** `1/8`, as each machine is told. */
export function readPart(text: string): Part {
  const [, n, of] = (/^([1-9]\d?)\/([1-9]\d?)$/.exec(text) ?? []).map(Number);
  if (!(n <= of)) throw new Error(`--parte: "${text}" no vale; usa, por ejemplo, 1/8`);
  return { n, of };
}

/** An empty folder for what that part leaves. Until `closePart`, it is not there for whoever joins them. */
export function openPart({ n, of }: Part, folder: string): string {
  const place = join(folder, `parte-${n}-de-${of}`);
  rmSync(place, { recursive: true, force: true });
  mkdirSync(place, { recursive: true });
  return place;
}

export const closePart = <T>(place: string, { n, of }: Part, about: T): void =>
  writeFileSync(join(place, LABEL), JSON.stringify({ n, of, about } satisfies Label<T>));

/** Which of `count` things are of that part. */
export const isMine =
  ({ n, of }: Part) =>
  (_: unknown, i: number): boolean =>
    i % of === n - 1;

/**
 * All the parts that are in `folder`, in their order. If there is one missing, there is no `verdict`: `names` can tell
 * what was in it.
 */
export function readParts<T>(
  folder: string,
  verdict: string,
  names: (part: Part) => string = ({ n }) => String(n),
): (Label<T> & { place: string })[] {
  const parts = (existsSync(folder) ? readdirSync(folder) : [])
    .map((name) => join(folder, name))
    .filter((place) => existsSync(join(place, LABEL)))
    .map((place) => ({ place, ...(JSON.parse(readFileSync(join(place, LABEL), 'utf8')) as Label<T>) }))
    .toSorted((a, b) => a.n - b.n);
  if (parts.length === 0) throw new Error(`no ha llegado ninguna parte a ${folder}: sin ellas no hay ${verdict}`);
  const [{ of }] = parts;
  if (parts.some((part) => part.of !== of)) throw new Error(`en ${folder} hay partes de repartos distintos`);
  const missing = Array.from({ length: of }, (_, i) => ({ n: i + 1, of })).filter(({ n }) =>
    parts.every((part) => part.n !== n),
  );
  if (missing.length > 0)
    throw new Error(`de las ${of} partes faltan: ${missing.map(names).join(', ')}. Sin ellas no hay ${verdict}`);
  return parts;
}
