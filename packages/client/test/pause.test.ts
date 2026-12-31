import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Biome, Difficulty, Phase, RUINS, USUAL_SEEDS, storeOf } from '@ce/shared';
import { StateSounds } from '../src/sound/states.ts';
import { table } from './table.ts';

beforeEach(() => {
  vi.stubGlobal('document', { hidden: false });
});

it('la dificultad alta se anuncia al empezar cada partida, no al elegirla ni con cada cambio', () => {
  const { host, game, banners, deliver } = table();
  const { Normal, Hard } = Difficulty;
  const tell = (difficulty: Difficulty): void =>
    game.updateRun({
      difficulty,
      stretch: 0,
      since: 1,
      biome: Biome.Forest,
      lands: [],
      roads: [],
      ahead: null,
      seeds: USUAL_SEEDS,
      leader: 0,
      sap: 0,
      boons: [],
      choice: [],
      iced: storeOf(0, 0, 0),
      dimmed: [],
      luck: false,
      resumes: false,
      village: RUINS,
      tale: null,
      players: [],
    });
  host.world.phase = Phase.Lobby;
  game.welcome(0, 2);
  for (const difficulty of [Normal, Hard, Normal, Hard]) {
    tell(difficulty);
    deliver(2);
  }
  expect(banners).toEqual([]);
  host.world.phase = Phase.Playing;
  deliver(4);
  tell(Hard);
  expect(banners).toEqual(['Dificultad alta']);
  host.world.phase = Phase.Lost;
  deliver(2);
  tell(Normal);
  host.world.phase = Phase.Playing;
  deliver(2);
  expect(banners).toEqual(['Dificultad alta']);
});

it('el sonido puede llegar con la partida empezada: sigue lo que se ve, y olvida lo de la anterior', () => {
  const { game, deliver } = table();
  game.welcome(0, 2);
  deliver(4);
  const states = { update: vi.fn<() => void>(), forget: vi.fn<() => void>(), resume: vi.fn<() => void>() };
  game.states = states as unknown as StateSounds;
  deliver(2);
  expect(states.update).toHaveBeenCalled();
  expect(states.forget).not.toHaveBeenCalled();
  // Whoever comes back finds another moment, or another game.
  game.welcome(0, 2);
  deliver(2);
  expect(states.forget).toHaveBeenCalledOnce();
});

describe('la pausa', () => {
  it('jugando solo no pasa nada mientras dura, y después sigue donde estaba', () => {
    const { host, link, asked, game, drawn, deliver } = table();
    link.waits = true;
    game.welcome(0, 2);
    deliver(4);
    expect(game.pause(true)).toBe(true);
    const before = { frames: drawn.length, updates: asked.updates };
    const sent = vi.spyOn(host, 'input');
    for (let i = 0; i < 30; i++) game.frame(1 / 30);
    expect({ frames: drawn.length, updates: asked.updates }).toEqual(before);
    expect(sent).not.toHaveBeenCalled();
    expect(asked.still).toBe(30);
    expect(game.pause(false)).toBe(false);
    game.frame(1 / 30);
    expect(sent).toHaveBeenCalledTimes(1);
    expect(asked.updates).toBe(before.updates + 1);
  });

  it('con más gente la partida sigue, y sigue avisando al servidor de que hay alguien', () => {
    const { host, asked, game, drawn, deliver } = table();
    game.welcome(0, 2);
    deliver(4);
    expect(game.pause(true)).toBe(false);
    const { tick } = host.world,
      frames = drawn.length;
    const sent = vi.spyOn(host, 'input');
    deliver(30);
    expect(host.world.tick).toBe(tick + 30);
    expect(drawn.length).toBe(frames + 30);
    expect(sent).toHaveBeenCalledTimes(30);
    expect(asked.still).toBe(0);
  });

  it('los avisos cortados y los carteles siguen solo si la partida estuvo detenida', () => {
    const resume = vi.spyOn(StateSounds.prototype, 'resume');
    const { link, held, game } = table();
    game.states = new StateSounds();
    for (const on of [true, false]) game.pause(on);
    link.waits = true;
    for (const on of [false, true, true]) game.pause(on);
    expect(resume).not.toHaveBeenCalled();
    for (const on of [false, false]) game.pause(on);
    expect(resume).toHaveBeenCalledTimes(1);
    expect(held).toEqual([true, false]);
    resume.mockRestore();
  });
});
