import { beforeEach, describe, expect, it } from 'vitest';
import { Crop, Deed, PLOTS, Phase, Stage, type PlotView } from '@ce/shared';
import type { FrameData } from '../src/render/moment.ts';
import { Sown } from '../src/seed-choice.ts';
import { KEEPER, Yard } from '../src/render/yard.ts';

const STEP = 1 / 30;
let shown: { x: number; y: number }[],
  here: Set<number>,
  yard: Yard,
  scene: { calm: boolean; fx: { add: () => number } },
  sown: Sown,
  glints = 0;
const make = (calm = false): void => {
  shown = [];
  here = new Set();
  sown = new Sown();
  scene = { calm, fx: { add: () => (glints += 1) } };
  const cast = {
    show: (_: unknown, x: number, y: number) => void shown.push({ x, y }),
    isHere: (id: number) => void here.add(id),
    sown,
  };
  yard = new Yard(scene as unknown as ConstructorParameters<typeof Yard>[0], cast);
};
beforeEach(() => make());

/** After so many seconds. */
function run(seconds: number, f: FrameData | null = null, unseen = false): FrameData {
  let last = yard.step(0, f, unseen);
  for (let t = 0; t < seconds; t += STEP) last = yard.step(STEP, f, unseen);
  return last;
}
const stages = ({ plots }: FrameData): number[] => plots.map(({ stage }) => stage);
const player = (id: number, x = 31, y = 31) => ({ id, x, y, aim: 0, moving: false });
function game(phase: number, me = 0, plots: Partial<PlotView>[] = [], ids = [0]): FrameData {
  const all = Array.from({ length: 12 }, (_, i) => ({ stage: Stage.Empty, crop: 0, progress: 0, ...plots[i] }));
  const s = { phase, tick: 9, players: ids.map((id) => player(id, 31 + id, 31)), plots: all };
  return { a: s, b: s, t: 1, me, x: 31, y: 31, aim: 0, plots: all, mine: { moving: false } } as unknown as FrameData;
}

describe('la granja del menú', () => {
  it('tiene plantas en todas sus fases desde que se ve', () => {
    expect(new Set(stages(run(0, null, true)))).toEqual(new Set([Stage.Dry, Stage.Growing, Stage.Ripe]));
  });

  it('si ya se miraba, brota poco a poco en lugar de aparecer', () => {
    expect(stages(run(0)).every((stage) => stage === Stage.Empty)).toBe(true);
    const some = stages(run(0.5)).filter((stage) => stage !== Stage.Empty).length;
    expect(some).toBeGreaterThan(0);
    expect(some).toBeLessThan(12);
    expect(stages(run(1.2))).not.toContain(Stage.Empty);
  });

  it('alguien riega, cosecha y vuelve a plantar, y nunca se queda sin plantas ni sin nada que hacer', () => {
    const does = new Set<number>();
    let idle = 0,
      longest = 0;
    for (let t = 0; t < 300; t += STEP) {
      const f = yard.step(STEP, null, true),
        [keeper] = f.b.players;
      if (keeper.deedAge < 2) does.add(keeper.deed);
      idle = keeper.moving || keeper.deedAge < 30 ? 0 : idle + STEP;
      longest = Math.max(longest, idle);
      expect(stages(f).filter((stage) => stage >= Stage.Growing).length).toBeGreaterThan(5);
    }
    expect([...does].toSorted((a, b) => a - b)).toEqual(
      [Deed.Plant, Deed.Water, Deed.Harvest].toSorted((a, b) => a - b),
    );
    expect(longest).toBeLessThan(5);
  });

  it('en la sala sigue ahí, y quien la cuida va a su sitio en el equipo', () => {
    const before = run(3).b.players[0].x;
    const first = yard.step(STEP, game(Phase.Lobby), false);
    expect(Math.abs(first.x - before)).toBeLessThan(8);
    const last = run(3, game(Phase.Lobby));
    expect([last.x, last.y]).toEqual([31, 31]);
    expect(stages(last)).not.toContain(Stage.Empty);
  });

  it('al zarpar cada planta da paso a lo que hay en la partida, una tras otra, y en un segundo no queda nada suyo', () => {
    run(3, null, true);
    run(2, game(Phase.Lobby));
    const f = game(Phase.Playing);
    shown = [];
    const halfway = stages(run(0.2, f)).filter((stage) => stage !== Stage.Empty).length;
    expect(halfway).toBeGreaterThan(0);
    expect(halfway).toBeLessThan(12);
    expect(run(1, f)).toBe(f);
    expect(new Set(shown.map(({ x, y }) => `${x} ${y}`)).size).toBe(shown.length);
    for (const { x, y } of shown) expect(PLOTS).toContainEqual({ x, y });
  });

  it('a una partida empezada se entra sin que se vea ni un momento lo del menú', () => {
    run(3, null, true);
    const f = game(Phase.Playing, 1, [{ stage: Stage.Ripe, crop: 2 }], [0, 1]);
    shown = [];
    expect(yard.step(STEP, f, false)).toBe(f);
    expect([yard.lit, shown.length]).toEqual([0, 0]);
  });

  it('si en la sala se eligen semillas, al zarpar se recogen esas', () => {
    run(3, null, true);
    sown.sow([Crop.Corn, Crop.Onion, Crop.Pumpkin]);
    run(1, game(Phase.Lobby));
    const first = yard.step(STEP, game(Phase.Playing), false).plots.filter(({ stage }) => stage !== Stage.Empty);
    expect(first.length).toBeGreaterThan(8);
    expect(new Set(first.map(({ stage }) => stage))).toEqual(new Set([Stage.Ripe]));
    expect(new Set(first.map(({ crop }) => crop))).toEqual(new Set([Crop.Corn, Crop.Onion, Crop.Pumpkin]));
  });

  it('a otra partida también da paso, como a la primera', () => {
    const gathered = [1, 2].map(() => {
      run(3, null, true);
      run(2, game(Phase.Lobby));
      shown = [];
      run(1.1, game(Phase.Playing));
      return shown.length;
    });
    expect(gathered[0]).toBeGreaterThan(5);
    expect(gathered[1]).toBeGreaterThan(5);
  });

  it('si quien la cuidaba es otra persona, va a su sitio y quien mira no se mueve', () => {
    const before = run(3, null, true).b.players[0].x;
    expect(here).toEqual(new Set([KEEPER]));
    const f = game(Phase.Lobby, 1, [], [0, 1]);
    const first = yard.step(STEP, f, false),
      [keeper, me] = first.b.players;
    expect(Math.abs(keeper.x - before)).toBeLessThan(8);
    expect(keeper.moving).toBe(true);
    expect([first.x, first.y, me]).toEqual([f.x, f.y, f.b.players[1]]);
    expect(run(3, f).b.players).toEqual(f.b.players);
  });

  it('en la sala, lo que ya hay plantado en la partida se ve antes que lo del menú', () => {
    run(3, null, true);
    run(2, game(Phase.Lobby));
    // A journey that goes on from another day.
    const plots = Array.from({ length: 12 }, (_, i): Partial<PlotView> =>
      i % 2 ? {} : { stage: Stage.Ripe, crop: 2 },
    );
    const f = game(Phase.Playing, 0, plots);
    shown = [];
    const first = yard.step(STEP, f, false);
    for (let i = 0; i < 12; i += 2) expect(first.plots[i]).toBe(f.plots[i]);
    expect(run(1.1, f)).toBe(f);
    for (const { x, y } of shown) expect(PLOTS.findIndex((plot) => plot.x === x && plot.y === y) % 2).toBe(1);
  });

  it('desde lejos se nota el color: casi la mitad está en su punto, y algo brilla', () => {
    let least = 12;
    for (let t = 0; t < 300; t += STEP)
      least = Math.min(least, stages(yard.step(STEP, null, true)).filter((stage) => stage === Stage.Ripe).length);
    expect(least).toBeGreaterThan(2);
    expect(glints).toBeGreaterThan(50);
  });

  it('si llega con la partida ya empezada, no pone nada suyo', () => {
    const f = game(Phase.Playing, 0, [{ stage: Stage.Ripe, crop: 2 }]);
    expect(yard.step(STEP, f, false)).toBe(f);
    expect([yard.lit, shown.length]).toEqual([0, 0]);
  });

  it('quien la cuidaba y no está en la partida no deja nada a medias', () => {
    run(3, null, true);
    const f = game(Phase.Playing, 2, [], [2]);
    expect(run(1.1, f)).toBe(f);
    expect(f.b.players.some(({ id }) => id === KEEPER)).toBe(false);
  });

  it('para quien pide calma nada crece ni se mueve', () => {
    make(true);
    const where = (f: FrameData): unknown => structuredClone([stages(f), f.b.players]);
    expect(where(run(0))).toEqual(where(run(20)));
    const f = game(Phase.Playing);
    expect([run(1.1, f).x, yard.lit]).toEqual([31, 0]);
  });
});
