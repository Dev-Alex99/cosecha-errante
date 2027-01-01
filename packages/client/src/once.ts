/**
 * What there is to know of something that does not change, as a list of a snapshot: several ask for it in every frame, and
 * going through all of it each time leaves garbage.
 */
export function once<K extends object, T extends object | string | null>(find: (of: K) => T): (of: K) => T {
  const known = new WeakMap<K, T>();
  return (of) => {
    let found = known.get(of);
    if (found === undefined) known.set(of, (found = find(of)));
    return found;
  };
}
