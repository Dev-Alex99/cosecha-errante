/**
 * The items for which `step` says true, and whatever was added to the list while it was walked: a shot that breaks into
 * others, a crop that falls out of another. Those wait for the next tick to take their first step.
 */
export function walk<T>(list: T[], step: (item: T) => boolean): T[] {
  const count = list.length;
  // It only visits the items there were at the start.
  const kept = list.filter(step);
  for (let i = count; i < list.length; i++) kept.push(list[i]);
  return kept;
}
