import { beforeEach, describe, expect, it } from 'vitest';
import { Crop, Deed, PLOTS, Phase, Stage, type PlotView } from '@ce/shared';
import type { FrameData } from '../src/render/moment.ts';
import { Sown } from '../src/seed-choice.ts';
import { KEEPER, Yard } from '../src/render/yard.ts';

const STEP = 1 / 30;
let shown: { x: number; y: number; crop: number }[],
  here: Set<number>,
  yard: Yard,
  scene: { calm: boolean; fx: { add: (clip: string, x: number, y: number) => number } },
  sparks: { x: number; y: number }[],
  sown: Sown;
const make = (calm = false): void => {
  shown = [];
  here = new Set();
  sown = new Sown();
  sparks = [];
  scene = { calm, fx: { add: (_, x, y) => sparks.push({ x, y }) } };
  const cast = {
    show: (_: unknown, x: number, y: number, crop: number) => void shown.push({ x, y, crop }),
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
    expect(shown).toHaveLength(12);
  });

  it('de la que está seca no se recoge nada', () => {
    run(0, null, true);
    run(0.1, game(Phase.Lobby));
    run(1.1, game(Phase.Playing));
    expect(shown).toHaveLength(11);
    expect(shown.some(({ x, y }) => x === PLOTS[11].x && y === PLOTS[11].y)).toBe(false);
  });

  it('a una partida empezada se entra sin que se vea ni un momento lo del menú', () => {
    run(3, null, true);
    const f = game(Phase.Playing, 1, [{ stage: Stage.Ripe, crop: 2 }], [0, 1]);
    shown = [];
    expect(yard.step(STEP, f, false)).toBe(f);
    expect([yard.lit, shown.length]).toEqual([0, 0]);
  });

  it('quien tenía la pestaña oculta al zarpar encuentra la partida como está, sin nada del menú', () => {
    const at = (f: FrameData, tick: number): FrameData => ({ ...f, b: { ...f.b, tick } });
    for (const [late, gathers] of [
      [20, true],
      [11 * 30, false],
    ] as const) {
      make();
      run(3, null, true);
      run(0.2, at(game(Phase.Lobby), 50));
      const f = at(game(Phase.Playing), 50 + late);
      expect(yard.step(STEP, f, false) !== f).toBe(gathers);
      expect(yard.lit > 0).toBe(gathers);
    }
  });

  it('por deprisa que se zarpe, quien juega se ve donde está; los demás, aún de camino', () => {
    for (const me of [0, 1]) {
      make();
      run(3, null, true);
      yard.step(STEP, game(Phase.Lobby, me, [], [0, 1]), false);
      const f = game(Phase.Playing, me, [], [0, 1]),
        now = yard.step(STEP, f, false);
      expect([now.x, now.y, now.aim]).toEqual([f.x, f.y, f.aim]);
      expect(now.b.players[me]).toBe(f.b.players[me]);
      expect(now.b.players[0].x === 31).toBe(me === 0);
    }
  });

  it('mientras va a su sitio no se reserva nada en cada cuadro, ni se toca lo que dice la partida', () => {
    for (const me of [0, 1]) {
      make();
      run(3, null, true);
      const f = game(Phase.Lobby, me, [], [0, 1]),
        before = structuredClone([f.a.players, f.mine]);
      const parts = ({ a, b, mine }: FrameData): unknown[] => [a, b, a.players, b.players, b.players[0], mine];
      const first = parts(yard.step(STEP, f, false)),
        second = parts(yard.step(STEP, f, false));
      for (const [i, one] of first.entries()) expect(second[i]).toBe(one);
      expect([f.a.players, f.mine]).toEqual(before);
    }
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
    expect(sparks.length).toBeGreaterThan(50);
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
    // Nobody runs: they are in their place as soon as there is a room.
    expect(yard.step(STEP, game(Phase.Lobby), false).x).toBe(31);
    expect([run(1.1, f).x, yard.lit]).toEqual([31, 0]);
  });

  it('quien la cuida anda a su paso, mira adonde va y trabaja parado junto a la planta que le hace falta', () => {
    const order: number[] = [Deed.Water, Deed.Harvest, Deed.Plant],
      needs = [Stage.Dry, Stage.Ripe, Stage.Empty];
    const steps: { walks: number; moving: boolean; turned: number }[] = [],
      done: { deed: number; plot: number }[] = [],
      wrong: unknown[] = [];
    let was = run(STEP, null, true),
      [before] = structuredClone(was.b.players),
      stood = stages(was);
    for (let t = 0; t < 200; t += STEP) {
      was = yard.step(STEP, null, true);
      const [keeper] = was.b.players,
        { x, y, aim, moving, deed, deedCrop, deedAge } = keeper,
        way = Math.atan2(y - before.y, x - before.x);
      steps.push({ walks: Math.hypot(x - before.x, y - before.y), moving, turned: moving ? Math.cos(aim - way) : 1 });
      if (deedAge < before.deedAge) {
        const at = shown.at(-1)!,
          plot = PLOTS.findIndex((one) => one.x === at.x && one.y === at.y),
          { crop } = was.plots[plot];
        // Beside it and looking at it, and it is that one that gives what is seen.
        const isRight =
          x < at.x &&
          Math.hypot(at.x - x, at.y - y) < 20 &&
          Math.abs(aim) < 0.5 &&
          stood[plot] === needs[order.indexOf(deed)] &&
          at.crop === crop &&
          deedCrop === crop;
        if (!isRight) wrong.push({ t, plot, deed });
        done.push({ deed, plot });
      }
      stood = stages(was);
      before = { ...keeper };
    }
    expect(wrong).toEqual([]);
    expect(Math.max(...steps.map(({ walks }) => walks))).toBeLessThan(2);
    expect(steps.filter(({ walks, moving }) => moving !== walks > 0)).toEqual([]);
    expect(Math.min(...steps.map(({ turned }) => turned))).toBeGreaterThan(0.99);
    expect(done[0]).toEqual({ deed: Deed.Water, plot: 11 });
    expect(done.length).toBeGreaterThan(20);
    // Once it is pulled out, another one is planted there, and it gets water. Then, somewhere else.
    const follows = done.slice(1).filter(({ deed, plot }, i) => {
      const last = done[i],
        isSame = plot === last.plot;
      return deed === Deed.Harvest
        ? last.deed === Deed.Water && !isSame
        : isSame && last.deed === (deed === Deed.Plant ? Deed.Harvest : Deed.Plant);
    });
    expect(follows).toHaveLength(done.length - 1);
  });

  it('una planta crece poco a poco hasta su punto, y ahí espera', () => {
    let f = run(0, null, true);
    const i = stages(f).indexOf(Stage.Growing),
      first = f.plots[i].progress;
    f = run(5);
    expect(f.plots[i].progress).toBeGreaterThan(first + 0.05);
    expect(f.plots[i].progress).toBeLessThan(first + 0.15);
    for (let t = 0; t < 30 && f.plots[i].stage === Stage.Growing; t += STEP) f = yard.step(STEP, null, false);
    expect(f.plots[i]).toMatchObject({ stage: Stage.Ripe, progress: 1 });
  });

  it('lo que brilla está en su punto, de uno en uno y nunca dos veces seguidas el mismo', () => {
    const glints: number[] = [];
    for (let t = 0; t < 30; t += STEP) {
      const many = sparks.length,
        f = yard.step(STEP, null, true);
      if (sparks.length === many) continue;
      expect(sparks.length - many).toBe(3);
      const plots = sparks
        .slice(many)
        .map(({ x, y }) => PLOTS.findIndex((one) => Math.hypot(one.x - x, one.y - y) < 16));
      expect(new Set(plots).size).toBe(1);
      expect(f.plots[plots[0]].stage).toBe(Stage.Ripe);
      expect(plots[0]).not.toBe(glints.at(-1));
      glints.push(plots[0]);
    }
    expect(glints.length).toBeGreaterThan(18);
    expect(glints.length).toBeLessThan(26);
  });

  it('quien la cuidaba va derecho a su sitio, seas tú u otra persona, mirando adonde va', () => {
    for (const me of [0, 1]) {
      make();
      const [from] = run(3, null, true).b.players;
      const start = { x: from.x, y: from.y },
        f = game(Phase.Lobby, me, [], [0, 1]);
      let last = Infinity;
      for (let i = 0; i < 6; i++) {
        const now = yard.step(STEP, f, false),
          one = me === 0 ? now : now.b.players[0],
          far = Math.hypot(one.x - 31, one.y - 31);
        expect(far).toBeLessThan(last);
        last = far;
        // On the line between both places.
        expect((one.x - 31) * (start.y - 31)).toBeCloseTo((one.y - 31) * (start.x - 31));
        expect(Math.cos(one.aim - Math.atan2(31 - start.y, 31 - start.x))).toBeCloseTo(1);
        expect(me === 0 ? now.mine.moving : now.b.players[0].moving).toBe(true);
        expect(now.a.players[0].x).toBe(now.b.players[0].x);
      }
    }
  });
});
