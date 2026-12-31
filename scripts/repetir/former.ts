/** A list as the state gives it, which counts it with a field, or as the snapshot does, with a real one. */
type Units = Record<number, number> & { length: number };

/**
 * Makes up for what the other version said in another way, so that the rest is still compared. Here, the lists with the
 * units of each crop: issue #236 added one, and they are longer. A crop that the other version did not know had none.
 * Only for the last change of that kind: replace it with the next one.
 */
export function matchCrops(base: unknown, here: unknown): void {
  if (!base || !here) return;
  for (const name of ['stock', 'iced']) {
    const [before, now] = [base, here].map((all) => (all as Record<string, Units | undefined>)[name]);
    if (before && now) while (before.length < now.length) before[before.length++] = 0;
  }
}
