import { describe, expect, it } from 'vitest';
import {
  Biome,
  DAY_TICKS,
  Difficulty,
  EMBER,
  ENEMIES,
  FIRST_REIGN,
  HUNGER,
  LAST_NIGHT,
  Leg,
  sec,
  type BiomeId,
  type Enemy,
  type World,
} from '../src/index.ts';
import { live, waiting } from './queen-scene.ts';

const bossOf = (w: World): Enemy => w.enemies.find(({ kind }) => ENEMIES[kind].family === 'boss')!;
/** Long enough for a boss to forget whoever is not there. */
const LONG = LAST_NIGHT.forgets * 8;

/** Each boss that comes by night, just arrived, with that many players who have been there the whole day. */
function facing(biome: World['biome'], players: number, difficulty: Difficulty = Difficulty.Normal): World {
  const w = waiting(players, difficulty);
  w.biome = biome;
  w['wave'].worked = players * DAY_TICKS;
  live(w);
  return w;
}
/** Lets time go by, and nothing happens to anybody. */
function pass(w: World, ticks: number): void {
  const boss = bossOf(w),
    part = boss.hp / boss.maxHp,
    { state, brood } = boss;
  for (let i = 0; i < ticks; i++) {
    live(w);
    w.enemies = [boss];
    Object.assign(boss, { hp: boss.maxHp * part, state, brood, age: 0 });
  }
}
const goes = (w: World, ...ids: number[]): void => ids.forEach((id) => w.setAbsent(id, true));
const back = (w: World, ...ids: number[]): void => ids.forEach((id) => w.setAbsent(id, false));

const BOSSES = [
  ['la Reina', Biome.Forest, FIRST_REIGN.steps.map(([part]) => part)],
  ['el Rescoldo', Biome.Volcano, EMBER.steps],
  ['el Hambre Blanca', Biome.Ice, HUNGER.steps],
] as const;

describe.each(BOSSES)('quien se queda solo ante %s', (_, biome, steps) => {
  it('lo tiene cada vez más cerca del de una persona sola', () => {
    const alone = bossOf(facing(biome, 1)).maxHp;
    const w = facing(biome, 4),
      whole = bossOf(w).maxHp;
    goes(w, 1, 2, 3);
    const lives = [bossOf(w).maxHp];
    // It is not a gift: at that moment it is almost the same one.
    expect(lives[0]).toBeGreaterThan(alone + (whole - alone) * 0.7);
    for (let i = 0; i < 8; i++) {
      pass(w, LONG / 8);
      lives.push(bossOf(w).maxHp);
    }
    expect(lives).toEqual(lives.toSorted((a, b) => b - a));
    // What is left is for the beds of the rest, which are still there.
    expect(lives.at(-1)!).toBeLessThan(alone + (whole - alone) * (LAST_NIGHT.leftBeds + 0.05));
    expect(lives.at(-1)!).toBeGreaterThan(alone);
  });

  it('no le quita ni le devuelve nada a lo que ya le habían hecho, ni al irse ni al volver', () => {
    const w = facing(biome, 4),
      boss = bossOf(w),
      whole = boss.maxHp;
    boss.hp = whole * 0.83;
    goes(w, 1, 2, 3);
    pass(w, LONG);
    expect(boss.hp / boss.maxHp).toBeCloseTo(0.83);
    back(w, 1, 2, 3);
    expect(boss.maxHp).toBeCloseTo(whole);
    expect(boss.hp / boss.maxHp).toBeCloseTo(0.83);
  });

  it('no pierde ni gana una parte de su vida porque alguien se vaya justo en el cambio', () => {
    for (const [lost, part] of steps.entries()) {
      const w = facing(biome, 4),
        boss = bossOf(w);
      Object.assign(boss, { brood: lost, hp: boss.maxHp * part + 1e-6 });
      for (let i = 0; i < 6; i++) {
        (i % 2 === 0 ? goes : back)(w, 1, 2, 3);
        pass(w, sec(1));
        expect(boss.hp / boss.maxHp).toBeCloseTo(part, 5);
        expect(boss.brood).toBe(lost);
      }
    }
  });
});

/** That boss in that stretch, and its life each second after they are only that many. */
function shrinking(biome: BiomeId, stretch: number, difficulty: Difficulty, from: number, to: number): number[] {
  const w = waiting(from, difficulty);
  Object.assign(w, { biome, stretch });
  w['wave'].worked = from * DAY_TICKS;
  live(w);
  const lives = [bossOf(w).maxHp];
  goes(w, ...Array.from({ length: from - to }, (_, i) => to + i));
  lives.push(bossOf(w).maxHp);
  for (let i = 0; i < 40; i++) {
    pass(w, sec(1));
    lives.push(bossOf(w).maxHp);
  }
  return lives;
}

// The Queen is that of the first stretch, and the one that comes back has her own night.
describe.each([
  [1, BOSSES],
  [2, BOSSES.slice(1)],
  [3, BOSSES.slice(1)],
] as const)('en la etapa %i, que se vaya alguien nunca endurece al jefe', (stretch, bosses) => {
  const teams = [2, 3, 4].flatMap((from) => Array.from({ length: from - 1 }, (_, i) => [from, i + 1] as const));
  for (const [name, biome] of bosses)
    for (const difficulty of [Difficulty.Normal, Difficulty.Hard])
      it.each(teams)(`${name}, dificultad ${difficulty}: de %i a %i no sube nunca, y al final es menor`, (from, to) => {
        const [whole, ...later] = shrinking(biome, stretch - 1, difficulty, from, to);
        expect(Math.max(...later)).toBeLessThan(whole);
        expect(later.at(-1)!).toBeLessThan(whole * 0.995);
      });
});

describe('cuánto recuerda un jefe a quien se va', () => {
  it('un momento no le quita casi nada, y al volver es el de antes', () => {
    const w = facing(Biome.Forest, 4),
      whole = bossOf(w).maxHp;
    for (let i = 0; i < 10; i++) {
      goes(w, 1, 2, 3);
      const left = bossOf(w).maxHp;
      pass(w, sec(2));
      expect(bossOf(w).maxHp).toBeGreaterThan(left * 0.75);
      back(w, 1, 2, 3);
      expect(bossOf(w).maxHp).toBeCloseTo(whole);
      pass(w, sec(1));
    }
  });

  it('quien vuelve cuenta otra vez entero: haberse ido antes no abarata irse de nuevo', () => {
    const w = facing(Biome.Forest, 4);
    goes(w, 1, 2, 3);
    const first = bossOf(w).maxHp;
    pass(w, LONG);
    back(w, 1, 2, 3);
    goes(w, 1, 2, 3);
    expect(bossOf(w).maxHp).toBeCloseTo(first);
  });

  it('a quien llega con la noche empezada no lo echa de menos, por mucho que se quede', () => {
    const w = facing(Biome.Forest, 2),
      two = bossOf(w).maxHp;
    w.addPlayer(2);
    pass(w, LONG);
    const three = bossOf(w).maxHp;
    goes(w, 2);
    expect(three).toBeGreaterThan(two);
    expect(bossOf(w).maxHp).toBeLessThan(two + (three - two) * 0.5);
  });

  it('si vuelve uno de tres, los otros dos siguen olvidados', () => {
    const w = facing(Biome.Forest, 4);
    goes(w, 1, 2, 3);
    pass(w, LONG);
    back(w, 1);
    const two = facing(Biome.Forest, 4);
    goes(two, 2, 3);
    pass(two, LONG);
    expect(bossOf(w).maxHp).toBeCloseTo(bossOf(two).maxHp, 0);
  });

  it('cuenta también con quien se fue antes de que llegara la Reina que vuelve', () => {
    const alone = (leaves: number): number => {
      const w = waiting(4);
      Object.assign(w, { leg: Leg.Return, night: true, clock: 0, stretch: 2 });
      // As the last night has left it.
      Object.assign(w['wave'], { worked: 4 * DAY_TICKS, team: 4 });
      goes(w, 1, 2, 3);
      w.clock = LAST_NIGHT.returns - leaves;
      while (!bossOf(w)) live(w);
      return bossOf(w).maxHp;
    };
    expect(alone(LAST_NIGHT.returns - 1)).toBeLessThan(alone(1) * 0.9);
  });
});
