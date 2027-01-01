import { ALL, recall, recalled } from '../learnt.ts';

/** What the guide teaches, by the name with which the browser remembers it: see lessons.ts. */
export const LESSONS = [
  'feed',
  'plant',
  'water',
  'nest',
  'shoot',
  'dusk',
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

/** Whoever plays alone has nobody to do these with: without them there is nothing else to say. */
const IN_COMPANY: readonly LessonName[] = ['fallen'];

/** Whether there is something left to teach, with so many players. */
export function isLeft(known: ReadonlySet<LessonName>, players: number): boolean {
  for (const name of LESSONS) if (!known.has(name) && (players > 1 || !IN_COMPANY.includes(name))) return true;
  return false;
}

/** In this browser, by whoever plays there. */
export function learnt(): Set<LessonName> {
  const [first, ...rest] = recalled().split(' ');
  return new Set(LESSONS.filter((name) => (first === ALL) !== [first, ...rest].includes(name)));
}
export function written(known: ReadonlySet<LessonName>): string {
  return isLeft(known, 1) ? [...known].join(' ') : [ALL, ...LESSONS.filter((name) => !known.has(name))].join(' ');
}
/**
 * One more. Another tab may have learnt others, or have started again, and whoever took the guide away wants it nowhere.
 * Returns what the browser knows then.
 */
export function learn(name: LessonName): Set<LessonName> {
  const known = learnt().add(name);
  recall(written(known));
  return known;
}
