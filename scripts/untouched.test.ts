import { beforeAll, describe, expect, it } from 'vitest';
import { SAMPLE, fillIn, gather, hashGames, playAll, playTouched, sampleOf, type Team } from './equilibrio/run.ts';

describe('the games that other numbers do not touch', () => {
  // Somebody who stands still: each game lasts a few milliseconds, and no number makes it the same as another.
  const GAMES = SAMPLE + 3;
  const settings = {
    games: GAMES,
    workers: 1,
    strategies: ['medio', 'aLoMismo'],
    players: [1, 2],
    stretches: 1,
    act: false,
  } as const;
  const TEAMS = 4;
  const sample = sampleOf(GAMES);
  const [inside] = sample,
    outside = Array.from({ length: GAMES }, (_, game) => game).find((game) => !sample.has(game))!;
  let base: ReturnType<typeof gather>, all: string;
  beforeAll(async () => {
    const teams = await playAll(settings);
    [base, all] = [gather(teams), hashGames(teams)];
  });
  /** As if that game, of the first team, had been another one before the numbers changed. */
  const before = (game: number): typeof base =>
    new Map(base).set(game * TEAMS, { ...base.get(game * TEAMS)!, hash: 'another' });
  const copied = (teams: readonly Team[]): boolean[] => teams.map((team) => team.copied === true);

  it('are copied when the sample says that nothing changes for a strategy, with any number of players', async () => {
    const played = await playTouched(settings, before(inside));
    expect(played.size).toBe(GAMES * 2 + SAMPLE * 2);
    const teams = await fillIn(settings, before(inside), played);
    expect([copied(teams), hashGames(teams)]).toEqual([[false, false, true, true], all]);
  });

  it('are all played if somebody asks for it, or with so few that the sample is all of them', async () => {
    expect((await playTouched({ ...settings, exact: true }, base)).size).toBe(GAMES * TEAMS);
    const few = { ...settings, games: SAMPLE, strategies: ['medio'], players: [1] } as const;
    const played = await playTouched(few, new Map());
    expect([played.size, copied(await fillIn(few, new Map(), played))]).toEqual([SAMPLE, [false]]);
  });

  it('are played by a part that has none of the sample, because it cannot tell', async () => {
    const played = await playTouched(settings, base, (game) => game === outside);
    expect([...played.keys()].toSorted((a, b) => a - b)).toEqual([0, 1, 2, 3].map((team) => outside * TEAMS + team));
  });

  it('are played at the end if only another part has seen a change', async () => {
    const played = new Map([...base].filter(([index]) => sample.has(Math.floor(index / TEAMS))));
    const teams = await fillIn(settings, before(inside), played);
    expect([copied(teams), hashGames(teams)]).toEqual([[false, false, true, true], all]);
  });

  it('are told by games of all the seeds, always the same ones', () => {
    for (const games of [41, 200, 400, 2000]) {
      const places = [...sampleOf(games)].toSorted((a, b) => a - b);
      expect(places).toHaveLength(SAMPLE);
      expect(places).toEqual([...sampleOf(games)].toSorted((a, b) => a - b));
      expect(places.at(-1)).toBeLessThan(games);
      // Neither the first ones nor one in so many: half of them in each half, and odd and even.
      if (games < 200) continue;
      for (const some of [places.filter((n) => n < games / 2), places.filter((n) => n % 2 === 0)]) {
        expect(some.length).toBeGreaterThan(SAMPLE / 4);
        expect(some.length).toBeLessThan((SAMPLE * 3) / 4);
      }
    }
  });
});
