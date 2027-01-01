import { ofBrowser } from './storage.ts';

// Whether this browser still has something to learn: all that a page needs before the guide. See guide/names.ts.

export const LEARNT = 'ce:learnt';
/** Whoever knows it all, or wants no guide. With something after it, all but that, which could not be taught yet. */
export const ALL = '*';

/** What the browser had no room for: for this page it counts the same. */
let here: string | null = null;

export const recalled = (): string => here ?? ofBrowser.read(LEARNT) ?? '';
export function recall(text: string): void {
  here = ofBrowser.write(LEARNT, text) ? null : text;
}
export const lacks = (): boolean => !recalled().startsWith(ALL);
/** Whoever has done nothing yet of what the beast teaches: nothing else has to be looked at meanwhile. */
export const isNew = (): boolean => recalled() === '';
/** It is known what is left: all of it, or nothing. */
export const settle = (isAll: boolean): void => recall(isAll ? ALL : '');
/** Whoever knows it all does not even download the guide. */
export const isOfUse = (part: string): boolean => part !== 'guide' || recalled() !== ALL;
