interface Snapshot {
  players: { kills?: number }[];
}

/**
 * Makes up for what only the snapshot of the other version has, so that the rest is still compared. Here, the kills of
 * each player: issue #98 took them to the state of the run, and those of the world are compared anyway. Only for the last
 * change of that kind: replace it with the next one.
 */
export function matchView(base: unknown): void {
  if (!base) return;
  for (const p of (base as Snapshot).players) delete p.kills;
}
