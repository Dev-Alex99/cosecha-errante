/** Numbers from a seed from 1 to 2147483646, for the tests and the bots: the real ones belong to the World. */
export function seeded(seed: number): () => number {
  let state = seed;
  return () => (state = (state * 48271) % 2147483647) / 2147483647;
}
