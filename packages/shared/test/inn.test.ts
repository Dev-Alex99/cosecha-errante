import { describe, expect, it } from 'vitest';
import {
  BEAST,
  Biome,
  Btn,
  Building,
  CROPS,
  Crop,
  Deed,
  Ev,
  GUESTS,
  GameHost,
  Guest,
  MOUTH,
  PLOTS,
  Phase,
  RUINS,
  RecordedHost,
  Replay,
  SONG,
  Stage,
  Upgrade,
  World,
  computeShell,
  computeStats,
  decodeSnapshot,
  encodeSnapshot,
  handOver,
  isHosted,
  parseCommand,
  runState,
  type GuestId,
  type PlayerInput,
  type UpgradeId,
  type Village,
} from '../src/index.ts';
import { readState } from '../src/hash.ts';

const BUILT: Village = { ...RUINS, works: { [Building.Inn]: { level: 1, given: [], relic: false } } };
const input = (o: Partial<PlayerInput> = {}): PlayerInput => ({
  seq: 1,
  mx: 0,
  my: 0,
  ax: 100,
  ay: 0,
  buttons: 0,
  crop: 0,
  ...o,
});
const run = (w: World, ticks: number): void => {
  for (let i = 0; i < ticks; i++) w.step();
};

/** Each one goes as somebody, stands where it says, and nobody comes. */
function playing(...team: { guest: GuestId; x: number; y: number }[]): World {
  const w = new World(7);
  team.forEach(({ guest }, id) => {
    w.addPlayer(id);
    w.setGuest(id, guest);
  });
  w.start();
  Object.assign(w, { enemies: [], food: 40, stock: CROPS.map(() => 5) });
  team.forEach(({ x, y }, id) => Object.assign(w.players.get(id)!.mover, { x, y }));
  return w;
}
const plant = (w: World, i: number, stage: number, t = 0): object =>
  Object.assign(w.plots[i], { stage, t, crop: Crop.Corn });
const singer = (i: number) => ({ guest: Guest.Singer, ...PLOTS[i] });

describe('la cantora', () => {
  it('canta sola al segundo de estar quieta, y lo que la oye no crece ni despierta', () => {
    const w = playing(singer(1));
    const far = PLOTS.findIndex(({ x, y }) => Math.hypot(x - PLOTS[1].x, y - PLOTS[1].y) >= SONG.radius);
    plant(w, 0, Stage.Growing);
    plant(w, 1, Stage.Restless);
    plant(w, far, Stage.Growing);
    run(w, SONG.after - 1);
    expect(w.players.get(0)!.deed).not.toBe(Deed.Sing);
    expect(w.plots[0].t).toBeGreaterThan(0);
    run(w, 1);
    expect(w.players.get(0)!.deed).toBe(Deed.Sing);
    const [near, away] = [w.plots[0].t, w.plots[far].t];
    run(w, CROPS[Crop.Corn].restless + 10);
    expect(w.plots[0].t).toBe(near);
    expect(w.plots[1].stage).toBe(Stage.Restless);
    expect(w.plots[far].t).toBeGreaterThan(away);
    // Whoever draws knows it too: with each verse the deed is young again.
    const seen = decodeSnapshot(encodeSnapshot(w));
    expect(seen.players[0].deed).toBe(Deed.Sing);
    expect(seen.plots.slice(0, 2).map(({ waits }) => waits)).toEqual([false, true]);
  });

  it.each([
    ['andar', input({ mx: 1 })],
    ['disparar', input({ buttons: Btn.Fire })],
  ])('%s la calla en el acto, y tiene que volver a esperar', (_, does) => {
    const w = playing(singer(1));
    plant(w, 1, Stage.Restless);
    run(w, SONG.after);
    w.applyInput(0, does);
    w.step();
    expect(w.players.get(0)!.deed).not.toBe(Deed.Sing);
    const { t } = w.plots[1];
    run(w, 5);
    expect(w.plots[1].t).toBeGreaterThan(t);
    // All of that second again, and not when the next verse was going to be.
    Object.assign(w.players.get(0)!.mover, PLOTS[1]);
    plant(w, 1, Stage.Growing);
    run(w, SONG.after - 7);
    expect(w.players.get(0)!.deed).not.toBe(Deed.Sing);
    run(w, 2);
    expect(w.players.get(0)!.deed).toBe(Deed.Sing);
  });

  it('mirar a otro lado no la calla; que le den, irse o caer, sí', () => {
    const singing = (): World => {
      const w = playing(singer(1), { guest: Guest.Usual, x: 0, y: 0 });
      plant(w, 1, Stage.Restless);
      run(w, SONG.after);
      return w;
    };
    const w = singing();
    w.applyInput(0, input({ ax: -50, ay: 80 }));
    w.step();
    expect(w.players.get(0)!.deed).toBe(Deed.Sing);

    for (const happens of [
      (of: World) => of.hurtPlayer(of.players.get(0)!, 5),
      (of: World) => of.hurtPlayer(of.players.get(0)!, 999),
      (of: World) => of.setAbsent(0, true),
    ]) {
      const hurt = singing();
      happens(hurt);
      expect(hurt.players.get(0)!.deed).not.toBe(Deed.Sing);
      const { t } = hurt.plots[1];
      hurt.step();
      expect(hurt.plots[1].t).toBeGreaterThan(t);
    }
  });

  it('sin nada plantado cerca no canta a nadie, y empieza en cuanto lo hay', () => {
    const w = playing(singer(1));
    plant(w, w.plots.length - 1, Stage.Growing);
    run(w, SONG.after * 3);
    expect(w.players.get(0)!.deed).toBe(Deed.None);
    plant(w, 2, Stage.Growing);
    run(w, 1);
    expect(w.players.get(0)!.deed).toBe(Deed.Sing);
  });

  it('calla si ya no queda nadie a quien cantar', () => {
    const w = playing(singer(1));
    plant(w, 1, Stage.Growing);
    run(w, SONG.after + 20);
    expect(w.players.get(0)!.deed).toBe(Deed.Sing);
    plant(w, 1, Stage.Empty);
    run(w, 1);
    expect(w.players.get(0)!.deed).toBe(Deed.None);
  });

  it('se la oye a 60 unidades, y no más allá', () => {
    expect(SONG.radius).toBe(60);
    const held = (far: number): boolean => {
      const w = playing({ guest: Guest.Singer, x: PLOTS[1].x - far, y: PLOTS[1].y });
      // The closest one, so that there is somebody to sing to wherever she is.
      plant(w, 1, Stage.Growing);
      for (const i of [0, 2, 3]) plant(w, i, Stage.Growing);
      run(w, SONG.after + 1);
      const { t } = w.plots[1];
      run(w, 10);
      return w.plots[1].t === t;
    };
    expect([59, 61].map(held)).toEqual([true, false]);
  });

  it('quien no es ella no canta por estar quieto', () => {
    const w = playing({ guest: Guest.Muleteer, ...PLOTS[1] }, { guest: Guest.Usual, ...PLOTS[1] });
    plant(w, 1, Stage.Growing);
    run(w, SONG.after * 2);
    expect([...w.players.values()].map(({ deed }) => deed)).toEqual([Deed.None, Deed.None]);
  });
});

describe('quien se hospeda, con cebollas', () => {
  const { Growing, Restless, Dry } = Stage,
    { food } = CROPS[Crop.Onion],
    { grows } = CROPS[Crop.Onion].effect!.weeps!;
  const gives = (w: World, id: number): void =>
    w.applyInput(id, input({ buttons: Btn.Interact, crop: Crop.Onion, ax: 0 }));
  const AT_MOUTH = { guest: Guest.Usual, x: MOUTH.x, y: MOUTH.y },
    AFAR = { guest: Guest.Muleteer, x: MOUTH.x - 50, y: MOUTH.y + 90 };

  it('lo que llora la bestia no hace crecer lo que oye a la cantora, y sí lo demás', () => {
    const w = playing(singer(1), AT_MOUTH);
    w.seeds = [Crop.Corn, Crop.Chili, Crop.Onion];
    const far = PLOTS.findIndex(({ x, y }) => Math.hypot(x - PLOTS[1].x, y - PLOTS[1].y) >= SONG.radius);
    while (w.plots.length <= far) w.plots.push({ ...w.plots[0] });
    for (const i of [1, far]) Object.assign(w.plots[i], { stage: Growing, t: 10, crop: Crop.Corn });
    w.players.get(0)!.deed = Deed.Sing;
    gives(w, 1);
    expect([w.plots[1].t, w.plots[far].t]).toEqual([10, 10 + grows]);
  });

  it('una cebolla inquieta no despierta mientras le cantan, ni pierde lo que le quedaba', () => {
    const w = playing(singer(1));
    Object.assign(w.plots[1], { stage: Restless, t: CROPS[Crop.Onion].restless - 1 - SONG.after, crop: Crop.Onion });
    run(w, SONG.after + 90);
    expect([w.players.get(0)!.deed, w.plots[1].stage]).toEqual([Deed.Sing, Restless]);
    w.applyInput(0, input({ mx: 1 }));
    Object.assign(w.players.get(0)!.mover, { x: 0, y: 150 });
    run(w, 3);
    expect(w.plots[1].stage).toBe(Stage.Empty);
  });

  it.each([40, BEAST.foodMax - 2])('el arriero la da desde lejos con %i de comida, y riega igual', (before) => {
    const w = playing(AFAR);
    w.seeds = [Crop.Corn, Crop.Chili, Crop.Onion];
    Object.assign(w, { food: before });
    Object.assign(w.plots[1], { stage: Dry, crop: Crop.Corn });
    gives(w, 0);
    expect(w.food).toBeCloseTo(Math.min(BEAST.foodMax, before + food * 0.75));
    expect(w.plots[1].stage).toBe(Growing);
    expect(w.events.map(({ type }) => type)).toEqual(expect.arrayContaining([Ev.Toss, Ev.Weep]));
  });
});

describe('el arriero', () => {
  const REACH = GUESTS[Guest.Muleteer].stats.mouthReach!;
  /** As far as that from the mouth, over the edge of the shell that is closest to it. */
  const at = (far: number) => ({ x: MOUTH.x - far * 0.5, y: MOUTH.y + far * Math.sqrt(0.75) });
  const AFAR = at(REACH - 5);
  const feed = (w: World): void => w.applyInput(0, input({ buttons: Btn.Interact }));

  it('da de comer desde lejos, y le llega menos', () => {
    const w = playing({ guest: Guest.Usual, x: 0, y: 0 }, { guest: Guest.Muleteer, ...AFAR });
    w.applyInput(1, input({ buttons: Btn.Interact }));
    expect(w.food).toBeCloseTo(40 + CROPS[Crop.Corn].food * 0.75);
    expect(w.stock[Crop.Corn]).toBe(4);
    // Who, so that everybody sees it go from their hand to the mouth.
    const { events } = decodeSnapshot(encodeSnapshot(w));
    expect(events.filter(({ type }) => type === Ev.Toss)).toMatchObject([{ a: Crop.Corn, target: 1 }]);
    expect(w.events.some(({ type }) => type === Ev.Feed)).toBe(false);
  });

  it('al lado de la boca se la da en la mano, y más lejos no llega', () => {
    const near = playing({ guest: Guest.Muleteer, x: MOUTH.x, y: MOUTH.y });
    feed(near);
    expect(near.events.map(({ type }) => type)).toContain(Ev.Feed);
    expect(near.food).toBeCloseTo(40 + CROPS[Crop.Corn].food * 0.75);
    const far = playing({ guest: Guest.Muleteer, ...at(REACH + 1) });
    feed(far);
    expect(far.food).toBe(40);
  });

  it('nadie más llega desde ahí, y con la bestia llena no se tira nada', () => {
    const usual = playing({ guest: Guest.Usual, ...AFAR });
    feed(usual);
    expect(usual.food).toBe(40);
    const full = playing({ guest: Guest.Muleteer, ...AFAR });
    full.food = BEAST.foodMax;
    feed(full);
    expect(full.stock[Crop.Corn]).toBe(5);
  });

  it('en una parcela, la tecla sigue siendo de la parcela', () => {
    // Of the beds that open with more people, the closest one to the mouth.
    const i = PLOTS.findIndex(({ x, y }) => Math.hypot(x - MOUTH.x, y - MOUTH.y) < REACH - 10);
    const w = playing({ guest: Guest.Muleteer, ...PLOTS[i] });
    while (w.plots.length <= i) w.plots.push({ ...w.plots[0] });
    feed(w);
    expect(w.plots[i].stage).not.toBe(Stage.Empty);
    expect(w.food).toBe(40);
  });

  it('llega a 110 unidades de la boca, y nadie más que él', () => {
    expect(GUESTS[Guest.Muleteer].stats.mouthReach).toBe(110);
    const fedFrom = (far: number): boolean => {
      const w = playing({ guest: Guest.Muleteer, ...at(far) });
      feed(w);
      return w.food > 40;
    };
    expect([109, 111].map(fedFrom)).toEqual([true, false]);
  });

  it('lanzar pide una pulsación para cada vez; con la tecla abajo no sale otra, ni al acabar de regar', () => {
    const w = playing({ guest: Guest.Muleteer, ...AFAR });
    const hold = (ticks: number): void => {
      for (let i = 0; i < ticks; i++) {
        feed(w);
        w.step();
      }
    };
    hold(60);
    expect(w.stock[Crop.Corn]).toBe(4);
    w.applyInput(0, input());
    w.step();
    hold(60);
    expect(w.stock[Crop.Corn]).toBe(3);

    // From the two plots of the seventh bed, which are as close to the mouth as that.
    for (const i of [22, 23]) {
      const row = playing({ guest: Guest.Muleteer, ...PLOTS[i] });
      while (row.plots.length <= i) row.plots.push({ ...row.plots[0] });
      plant(row, i, Stage.Dry);
      for (let n = 0; n < 60; n++) {
        row.applyInput(0, input({ buttons: Btn.Interact }));
        row.step();
        // Watered, and on the way to the next one.
        if (n === 3) Object.assign(row.players.get(0)!.mover, AFAR);
      }
      expect(row.plots[i].stage).toBe(Stage.Growing);
      expect([row.stock[Crop.Corn], row.food <= 40], `${i}`).toEqual([5, true]);
    }
  });

  it('lo que se pulsa mientras la tecla descansa sale en cuanto puede, una vez', () => {
    const w = playing({ guest: Guest.Muleteer, ...AFAR });
    const press = (buttons: number): void => {
      w.applyInput(0, input({ buttons }));
      w.step();
    };
    press(Btn.Interact);
    press(0);
    for (let i = 0; i < 30; i++) press(Btn.Interact);
    expect(w.stock[Crop.Corn]).toBe(3);
  });

  it('en la boca, con la tecla abajo le sigue dando', () => {
    const w = playing({ guest: Guest.Muleteer, x: MOUTH.x, y: MOUTH.y });
    for (let i = 0; i < 30; i++) {
      feed(w);
      w.step();
    }
    expect(w.stock[Crop.Corn]).toBeLessThanOrEqual(1);
  });

  it('las mejoras multiplican lo suyo, no lo de todos', () => {
    const { ration } = computeStats([Upgrade.BigRation]);
    expect(computeStats([Upgrade.BigRation], Guest.Muleteer).ration).toBeCloseTo(ration * 0.75);
    // The same list, as somebody else.
    const none: readonly UpgradeId[] = [];
    expect(computeStats(none, Guest.Muleteer).mouthReach).toBe(REACH);
    expect(computeStats(none).mouthReach).toBe(MOUTH.r);
  });
});

describe('quién va', () => {
  const inside = (village: Village): GameHost => {
    const host = new GameHost(1, () => 7);
    host.world.setVillage(village);
    host.join();
    host.join();
    return host;
  };
  const guests = (host: GameHost): GuestId[] => runState(host.world, 0).players.map(({ guest }) => guest);

  it('sin la posada no hay a quién llevar; con ella, cada uno elige el suyo, aunque sea el mismo', () => {
    const ruined = inside(RUINS);
    ruined.command(0, { t: 'guest', guest: Guest.Singer });
    expect(guests(ruined)).toEqual([Guest.Usual, Guest.Usual]);
    const host = inside(BUILT);
    host.command(0, { t: 'guest', guest: Guest.Singer });
    host.command(1, { t: 'guest', guest: Guest.Singer });
    expect(guests(host)).toEqual([Guest.Singer, Guest.Singer]);
    host.command(1, { t: 'guest', guest: Guest.Usual });
    expect(guests(host)).toEqual([Guest.Singer, Guest.Usual]);
  });

  it('durante el viaje ya no se cambia, y al acabar siguen siendo quienes eran', () => {
    const host = inside(BUILT);
    host.command(0, { t: 'guest', guest: Guest.Muleteer });
    host.command(0, { t: 'start' });
    host.command(0, { t: 'guest', guest: Guest.Singer });
    expect(guests(host)).toEqual([Guest.Muleteer, Guest.Usual]);
    host.world.phase = Phase.Lost;
    host.command(0, { t: 'restart' });
    expect(host.world.phase).toBe(Phase.Playing);
    expect(guests(host)).toEqual([Guest.Muleteer, Guest.Usual]);
  });

  it('solo se lee a quien existe', () => {
    const read = (guest: unknown) => parseCommand(JSON.stringify({ t: 'guest', guest }));
    expect(read(Guest.Singer)).toEqual({ t: 'guest', guest: Guest.Singer });
    for (const guest of [99, -1, '1', null, undefined]) expect(read(guest)).toBeNull();
  });

  it('la abre su primer nivel, que no da nada más', () => {
    let village: Village = handOver({ ...RUINS, relics: [Biome.Forest] }, Building.Inn, null);
    for (const [crop, units] of [
      [Crop.Corn, 5],
      [Crop.Chili, 3],
      [Crop.Pumpkin, 2],
    ] as const)
      for (let i = 0; i < units; i++) {
        expect(isHosted(Guest.Singer, village)).toBe(false);
        village = handOver(village, Building.Inn, crop);
      }
    expect(isHosted(Guest.Singer, village)).toBe(true);
    expect(computeShell([], village)).toEqual(computeShell([], RUINS));
  });

  it('una partida grabada con ellos se repite igual', () => {
    const host = new RecordedHost(1, () => 7);
    host.world.setVillage(BUILT);
    host.join();
    host.command(0, { t: 'guest', guest: Guest.Singer });
    host.command(0, { t: 'start' });
    for (let i = 0; i < 60; i++) host.step();
    const replay = new Replay(host.recording!);
    while (replay.next());
    expect(replay.world.players.get(0)!.guest).toBe(Guest.Singer);
    expect(readState(replay.world)).toEqual(readState(host.world));
  });
});
