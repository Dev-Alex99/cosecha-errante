import { describe, expect, it } from 'vitest';
import { EnemyKind, Phase, TICK_RATE } from '../src/index.ts';
import { SCENARIOS, buildWorld, type ScenarioName } from '../src/scenarios.ts';

// What each scene of the Queen without her gown, and of the one that comes back, is for.

/** What the Queen of that scenario does, in order, with nobody moving. */
function herDoings(name: ScenarioName, seconds: number): string[] {
  const w = buildWorld(SCENARIOS[name]);
  const did: string[] = [];
  for (let i = 0; i < seconds * TICK_RATE; i++) {
    w.step();
    const state = w.enemies.find((e) => w.defOf(e).family === 'boss')?.state;
    if (state && did.at(-1) !== state) did.push(state);
  }
  return did;
}

describe('las escenas de la Reina', () => {
  it('cada fase de la Reina tiene el suyo: anida, se le rompe el vestido, embiste y choca', () => {
    expect(herDoings('reina-anida', 3).slice(0, 2)).toEqual(['lay', 'walk']);
    const breaks = buildWorld(SCENARIOS['reina-se-rompe']);
    breaks.hurtEnemy(breaks.enemies[0], 5, 1, 0, 0, 0);
    expect(breaks.enemies[0].state).toBe('shed');
    expect(herDoings('reina-embiste', 3).slice(0, 3)).toEqual(['aim', 'charge', 'skid']);
    expect(herDoings('reina-choca', 3).slice(0, 3)).toEqual(['aim', 'charge', 'stuck']);
    expect(herDoings('ultima-reina-embiste', 3).slice(0, 2)).toEqual(['aim', 'charge']);
  });

  it('en reina-se-rehace nadie la ataca, y en reina-cortada basta una piedra para que lo deje', () => {
    expect(herDoings('reina-se-rehace', 3).slice(0, 3)).toEqual(['walk', 'mend', 'walk']);
    const w = buildWorld(SCENARIOS['reina-cortada']);
    for (let i = 0; i < TICK_RATE; i++) w.step();
    const [queen] = w.enemies;
    expect(queen.state).toBe('mend');
    w.hurtEnemy(queen, 5, 1, 0, 0, 0);
    expect(queen.state).toBe('torn');
  });

  it('en aurora-falsa la luz se apaga y vuelve ella, y en ultima-reina-cae una piedra acaba el viaje', () => {
    expect(herDoings('aurora-falsa', 9)).toEqual(expect.arrayContaining(['climb']));
    const w = buildWorld(SCENARIOS['ultima-reina-cae']);
    w.hurtEnemy(
      w.enemies.find(({ kind }) => kind === EnemyKind.LastQueen)!,
      9,
      1,
      0,
      0,
      0,
    );
    for (let i = 0; i < 3; i++) w.step();
    expect(w.phase).toBe(Phase.Won);
  });
});
