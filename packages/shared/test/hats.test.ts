import { describe, expect, it } from 'vitest';
import {
  Building,
  Feat,
  GameHost,
  Leg,
  Phase,
  RUINS,
  RecordedHost,
  Replay,
  STOP,
  World,
  hatsOf,
  parseCommand,
  readSaved,
  runState,
  savedOf,
  type FeatId,
  type Saved,
  type Village,
} from '../src/index.ts';

const village = (level: number, ...feats: FeatId[]): Village => ({
  ...RUINS,
  works: { [Building.Inn]: { level, given: [], relic: false } },
  feats,
});
const inside = (group: Village): GameHost => {
  const host = new GameHost(1, () => 7);
  host.world.setVillage(group);
  host.join();
  host.join();
  return host;
};
const hats = (host: GameHost): (FeatId | null)[] => runState(host.world, 0).players.map(({ hat }) => hat);

describe('los sombreros', () => {
  it('son los que el grupo ha ganado, y están desde el segundo nivel de la posada', () => {
    expect([0, 1, 2].map((level) => hatsOf(village(level, Feat.Queen, Feat.Standing)))).toEqual([
      [],
      [],
      [Feat.Queen, Feat.Standing],
    ]);
    expect(hatsOf({ ...village(2), feats: undefined })).toEqual([]);
  });

  it('cada quien se pone el suyo, aunque sea el mismo, y se lo quita; uno que no han ganado, no', () => {
    const host = inside(village(2, Feat.Queen, Feat.Standing));
    host.command(0, { t: 'hat', hat: Feat.Queen });
    host.command(1, { t: 'hat', hat: Feat.Queen });
    expect(hats(host)).toEqual([Feat.Queen, Feat.Queen]);
    host.command(0, { t: 'hat', hat: Feat.Whole });
    host.command(1, { t: 'hat', hat: null });
    expect(hats(host)).toEqual([Feat.Queen, null]);
    const early = inside(village(1, Feat.Queen));
    early.command(0, { t: 'hat', hat: Feat.Queen });
    expect(hats(early)).toEqual([null, null]);
  });

  it('se puede cambiar en pleno viaje, y en el siguiente se sigue llevando', () => {
    const host = inside(village(2, Feat.Queen));
    host.command(0, { t: 'start' });
    host.command(0, { t: 'hat', hat: Feat.Queen });
    expect(hats(host)).toEqual([Feat.Queen, null]);
    host.world.phase = Phase.Lost;
    host.command(0, { t: 'restart' });
    expect(hats(host)).toEqual([Feat.Queen, null]);
  });

  it('solo se lee uno que existe, o ninguno', () => {
    const read = (hat: unknown) => parseCommand(JSON.stringify({ t: 'hat', hat }));
    expect([Feat.Late, null].map(read)).toEqual([
      { t: 'hat', hat: Feat.Late },
      { t: 'hat', hat: null },
    ]);
    for (const hat of [99, -1, '1', undefined]) expect(read(hat)).toBeNull();
  });

  it('otro día, quien llevaba uno vuelve con él, y con uno que no existe, sin nada', () => {
    const w = new World(1);
    w.addPlayer(0);
    w.start();
    Object.assign(w, { leg: Leg.Village, clock: STOP.arrives });
    const comesBack = (hat: unknown): FeatId | null => {
      const saved = JSON.parse(JSON.stringify(savedOf(w))) as Saved;
      Object.assign(saved.journey!.players[0], { hat });
      return readSaved(saved)!.journey!.players[0].hat;
    };
    expect(comesBack(Feat.Queen)).toBe(Feat.Queen);
    for (const hat of [99, -1, 1.5, '0', {}]) expect(comesBack(hat)).toBeNull();
  });

  it('quien se va del pueblo y vuelve lo lleva puesto, y ya no ha dicho que esté listo', () => {
    const w = new World(1);
    for (const id of [0, 1]) w.addPlayer(id);
    w.start();
    Object.assign(w, { leg: Leg.Village, clock: STOP.arrives });
    w.setHat(0, Feat.Queen);
    w.setReady(0, true);
    w.removePlayer(0);
    w.addPlayer(0);
    expect(w.players.get(0)).toMatchObject({ hat: Feat.Queen, ready: false });
  });

  it('una partida grabada con ellos se repite igual', () => {
    const host = new RecordedHost(1, () => 7);
    host.world.setVillage(village(2, Feat.Queen));
    host.join();
    host.command(0, { t: 'hat', hat: Feat.Queen });
    expect(hats(host)).toEqual([Feat.Queen]);
    host.command(0, { t: 'start' });
    host.step();
    const replay = new Replay(host.recording!);
    while (replay.next());
    expect(replay.world.players.get(0)!.hat).toBe(Feat.Queen);
    host.command(0, { t: 'hat', hat: null });
    host.step();
    const after = new Replay(host.recording!);
    while (after.next());
    expect(after.world.players.get(0)!.hat).toBeNull();
  });
});
