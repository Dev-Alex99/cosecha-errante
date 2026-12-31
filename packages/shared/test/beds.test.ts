import { describe, expect, it } from 'vitest';
import {
  ARENA_RX,
  ARENA_RY,
  BED_PLOTS,
  Btn,
  Crop,
  EnemyKind,
  GameHost,
  MAX_PLAYERS,
  MOUTH,
  NESTS,
  PLOTS,
  PLOTS_OPEN,
  Phase,
  Stage,
  decodeSnapshot,
  nearestPlot,
  sec,
  type Snapshot,
} from '../src/index.ts';

function hostWith(players: number): GameHost {
  const host = new GameHost(1, () => 7);
  for (let i = 0; i < players; i++) host.join();
  return host;
}
function playing(players: number): GameHost {
  const host = hostWith(players);
  host.command(0, { t: 'start' });
  return host;
}
/** After the next tick, which is when they open. */
function plotsOf(host: GameHost): number {
  host.step();
  return host.world.plots.length;
}
/** What the client of that seat sees. */
const seen = (host: GameHost, id = 0): Snapshot => decodeSnapshot(host.step()!.get(id)!.snapshot);
/** On a plot, and presses the key once. */
function work(host: GameHost, id: number, plot: number, crop: number = Crop.Corn): void {
  const { x, y } = PLOTS[plot];
  Object.assign(host.world.players.get(id)!.mover, { x, y });
  host.world.players.get(id)!.interactCd = 0;
  host.input(id, { seq: host.world.tick + 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: Btn.Interact, crop });
  host.step();
}

describe('how many beds there are', () => {
  it.each([
    [1, 12],
    [2, 15],
    [3, 18],
    [4, 21],
  ])('a team of %i starts with %i plots, all of them empty', (players, plots) => {
    const host = hostWith(players);
    // Before the start there are only those that every game has: the rest open in front of everybody.
    expect(seen(host).plots).toHaveLength(12);
    host.command(0, { t: 'start' });
    const { plots: open } = seen(host);
    expect(open).toHaveLength(plots);
    expect(open.every(({ stage }) => stage === Stage.Empty)).toBe(true);
  });

  it('opens whole beds, up to all there are', () => {
    expect(PLOTS_OPEN).toHaveLength(MAX_PLAYERS);
    for (const plots of PLOTS_OPEN) expect(plots % BED_PLOTS).toBe(0);
    // One more, for the team that wins it in a night.
    expect(PLOTS_OPEN.at(-1)! + BED_PLOTS).toBe(PLOTS.length);
  });

  it('whoever comes in halfway brings theirs, by day or by night, and what was growing goes on', () => {
    const host = playing(1);
    work(host, 0, 2);
    host.join();
    expect(plotsOf(host)).toBe(15);
    expect(host.world.plots[2].stage).toBe(Stage.Dry);
    host.world.night = true;
    host.join();
    expect(plotsOf(host)).toBe(18);
  });

  it('those of whoever leaves stay with what grows in them, and whoever comes in later finds them', () => {
    const host = playing(2);
    host.step();
    work(host, 1, 13, Crop.Chili);
    host.leave(1);
    expect(plotsOf(host)).toBe(15);
    expect(host.world.plots[13]).toMatchObject({ stage: Stage.Dry, crop: Crop.Chili });
    host.join();
    expect(plotsOf(host)).toBe(15);
    expect(host.world.plots[13].stage).toBe(Stage.Dry);
  });

  it('losing the connection and coming back opens and closes none', () => {
    const host = playing(3);
    host.step();
    host.setAbsent(2, true);
    expect(seen(host).plots).toHaveLength(18);
    host.setAbsent(2, false);
    host.reconnect(2);
    expect(seen(host, 2).plots).toHaveLength(18);
  });

  it('a seat with nobody in it at the start opens none until its player is there', () => {
    const host = hostWith(2);
    host.setAbsent(1, true);
    host.command(0, { t: 'start' });
    expect(plotsOf(host)).toBe(12);
    host.setAbsent(1, false);
    expect(plotsOf(host)).toBe(15);
  });

  it('coming and going before the start leaves nothing open', () => {
    const host = hostWith(4);
    for (const id of [1, 2, 3]) host.leave(id);
    host.command(0, { t: 'start' });
    expect(plotsOf(host)).toBe(12);
  });

  it('another game has those of the team that plays it', () => {
    const host = playing(4);
    host.step();
    work(host, 0, 19);
    host.leave(3);
    host.leave(2);
    expect(plotsOf(host)).toBe(21);
    host.world.phase = Phase.Lost;
    host.command(0, { t: 'restart' });
    expect(plotsOf(host)).toBe(15);
    expect(host.world.plots.every(({ stage }) => stage === Stage.Empty)).toBe(true);
    host.world.phase = Phase.Won;
    host.join();
    host.command(0, { t: 'restart' });
    expect(plotsOf(host)).toBe(18);
  });
});

describe('a bed that is not open', () => {
  it('cannot be planted, and once open it is like any other', () => {
    const host = playing(1),
      last = PLOTS_OPEN[1] - 1;
    expect(nearestPlot(host.world.plots, PLOTS[last].x, PLOTS[last].y)).toBe(-1);
    work(host, 0, last);
    expect(plotsOf(host)).toBe(12);
    host.join();
    host.step();
    work(host, 0, last, Crop.Pumpkin);
    expect(host.world.plots[last]).toMatchObject({ stage: Stage.Dry, crop: Crop.Pumpkin });
  });

  it('the locusts eat from the new ones too', () => {
    const { world: w } = playing(4);
    w.step();
    w.enemies = [];
    w.plots[20] = {
      stage: Stage.Growing,
      crop: Crop.Corn,
      t: 0,
      patience: 1,
      compost: false,
      wild: false,
      frozen: false,
    };
    const locust = w.spawnEnemy(EnemyKind.Locust, PLOTS[20].x + 30, PLOTS[20].y)!;
    locust.cooldown = 0;
    for (const p of w.players.values()) Object.assign(p.mover, { x: -200, y: 0 });
    for (let i = 0; i < sec(6) && w.plots[20].stage !== Stage.Empty; i++) w.step();
    expect(w.plots[20].stage).toBe(Stage.Empty);
  });
});

describe('where they are', () => {
  /** From a point to the ring where the nests appear, more or less. */
  const toNests = ({ x, y }: { x: number; y: number }): number =>
    Math.min(
      ...Array.from({ length: 720 }, (_, i) => {
        const a = (i / 360) * Math.PI;
        return Math.hypot(x - Math.cos(a) * ARENA_RX * NESTS.ring, y - Math.sin(a) * ARENA_RY * NESTS.ring);
      }),
    );

  it('none is under another, near the heart, where a nest may be nor at the mouth', () => {
    PLOTS.forEach((plot, i) => {
      for (const other of PLOTS.slice(i + 1))
        expect(Math.max(Math.abs(plot.x - other.x), Math.abs(plot.y - other.y))).toBeGreaterThanOrEqual(24);
      expect(Math.hypot(plot.x, plot.y)).toBeGreaterThan(80);
      expect(toNests(plot)).toBeGreaterThan(20);
      expect(Math.hypot(plot.x - MOUTH.x, plot.y - MOUTH.y)).toBeGreaterThan(MOUTH.r + 22);
    });
  });
});
