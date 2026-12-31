import { ALL, LEARNT, lacks } from '../learnt.ts';
import { ofBrowser } from '../storage.ts';

/** What the guide teaches, by the name with which the browser remembers it: see lessons.ts. */
export const LESSONS = [
  'feed',
  'plant',
  'water',
  'nest',
  'shoot',
  'harvest',
  'hungry',
  'heart',
  'spent',
  'restless',
  'full',
  'awakened',
  'fallen',
] as const;
export type LessonName = (typeof LESSONS)[number];

/** In this browser, by whoever plays there. */
export function learnt(): Set<LessonName> {
  const known = (ofBrowser.read(LEARNT) ?? '').split(' ');
  return new Set(LESSONS.filter((name) => !lacks() || known.includes(name)));
}
export const written = (known: ReadonlySet<LessonName>): string =>
  known.size === LESSONS.length ? ALL : [...known].join(' ');
export const learn = (known: ReadonlySet<LessonName>): void => void ofBrowser.write(LEARNT, written(known));
