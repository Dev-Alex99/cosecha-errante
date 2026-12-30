import { Deed, ENEMIES, Ev, EnemyKind, Phase, Stage, type RosterEntry, type Snapshot } from '@ce/shared';
import type { Day, Journal } from './common.ts';

// Prototype of the interface (#149): what the team decided, told by what the screen already receives. In the game it would
// come from the server (#107), so that whoever comes in late also has it.

const day = (biome: number): Day => ({
  biome,
  harvested: 0,
  restless: 0,
  awakened: 0,
  fired: 0,
  fed: 0,
  killed: 0,
  nests: 0,
  survived: false,
});
const started = new Map<number, number>();

export function note(log: Journal, a: Snapshot | null, b: Snapshot, biome: number): void {
  if (b.phase === Phase.Playing && (!a || a.phase !== Phase.Playing)) {
    log.days = [];
    log.by.clear();
    log.sap = 0;
    started.clear();
  }
  if (!a || b.phase === Phase.Lobby) return;
  while (log.days.length < b.day) {
    if (log.days.length) log.days[log.days.length - 1].survived = true;
    log.days.push(day(biome));
  }
  const today = log.days[b.day - 1];
  if (!today) return;
  if (!b.night) today.biome = biome;
  for (const e of b.events) {
    if (e.type === Ev.Awaken) today.awakened++;
    if (e.type === Ev.Kill) {
      if (e.a === EnemyKind.Nest) today.nests++;
      else {
        today.killed++;
        if (ENEMIES[e.a as EnemyKind].family === 'awakened') log.sap++;
      }
    }
    if (e.type === Ev.Dawn && log.days.length > 1) log.days[log.days.length - 2].survived = true;
  }
  const woke = b.events.some((e) => e.type === Ev.Awaken || e.type === Ev.Eaten);
  b.plots.forEach((p, i) => {
    const before = a.plots[i];
    if (!before || woke || p.stage !== Stage.Empty) return;
    if (before.stage === Stage.Ripe) today.harvested++;
    if (before.stage === Stage.Restless) today.restless++;
  });
  for (const p of b.players) {
    const start = b.tick - p.deedAge,
      known = started.get(p.id);
    if (p.deed === Deed.None || (known !== undefined && start <= known + 1)) continue;
    started.set(p.id, start);
    let mine = log.by.get(p.id);
    if (!mine)
      log.by.set(p.id, (mine = { fed: 0, raised: 0, watered: 0, plucked: 0, fired: 0, planted: 0, harvested: 0 }));
    if (p.deed === Deed.Use) {
      today.fired++;
      mine.fired++;
    } else if (p.deed === Deed.Feed) {
      today.fed++;
      mine.fed++;
    } else if (p.deed === Deed.Plant) mine.planted++;
    else if (p.deed === Deed.Water) mine.watered++;
    else if (p.deed === Deed.Harvest) mine.harvested++;
  }
}

/** Something good of each one, and different. */
export function praise(log: Journal, roster: readonly RosterEntry[]): { id: number; text: string }[] {
  const kinds = [
    ['fed', (n: number) => `alimentó a la bestia ${n} veces`],
    ['watered', (n: number) => `regó ${n} plantas`],
    ['fired', (n: number) => `disparó ${n} cultivos`],
    ['harvested', (n: number) => `cosechó ${n} plantas`],
    ['planted', (n: number) => `plantó ${n} semillas`],
  ] as const;
  const left = new Set(roster.map((r) => r.id));
  const out: { id: number; text: string }[] = [];
  for (const [key, say] of kinds) {
    if (left.size === 0) break;
    const best = [...left].toSorted((a, b) => (log.by.get(b)?.[key] ?? 0) - (log.by.get(a)?.[key] ?? 0))[0];
    const n = log.by.get(best)?.[key] ?? 0;
    if (n < 2) continue;
    left.delete(best);
    out.push({ id: best, text: say(n) });
  }
  return out.toSorted((a, b) => a.id - b.id);
}
