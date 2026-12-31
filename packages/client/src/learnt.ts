import { ofBrowser } from './storage.ts';

// Whether this browser still has something to learn: all that a page needs before the guide. See guide/names.ts.

export const LEARNT = 'ce:learnt',
  /** Whoever knows it all, or wants no guide. */
  ALL = '*';

export const lacks = (): boolean => ofBrowser.read(LEARNT) !== ALL;
/** It is known what is left: all of it, or nothing. */
export const settle = (isAll: boolean): void => void ofBrowser.write(LEARNT, isAll ? ALL : '');
/** Whoever knows it all does not even download the guide. */
export const isOfUse = (part: string): boolean => part !== 'guide' || lacks();
