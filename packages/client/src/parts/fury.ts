import { OF_HER_FURY, OF_HER_RETURN } from '../sound/fury.ts';
export { Farewell } from '../render/farewell.ts';
export { Lane } from '../render/lane.ts';

/** Each one, when its moment comes. */
export const made = [
  ['fury', OF_HER_FURY],
  ['return', OF_HER_RETURN],
] as const;
