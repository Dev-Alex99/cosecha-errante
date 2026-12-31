import { describe, expect, it } from 'vitest';
import { emptyPlot } from '../src/systems/plots.ts';
import {
  BEAST,
  BED_PLOTS,
  Boon,
  DAY_TICKS,
  Difficulty,
  Ev,
  NIGHT_TICKS,
  Stage,
  World,
  nightBudget,
  sec,
} from '../src/index.ts';
import { playRun } from './run.ts';
import { eating, facing, live, queenOf, until, waiting } from './queen-scene.ts';

describe('su vida según cuántos son', () => {
  const both = [Difficulty.Normal, Difficulty.Hard];
  /** With the beds of `beds` players, when only `there` of them have been there since the day began. */
  const born = (difficulty: Difficulty, beds: number, there: number): World => {
    const w = waiting(beds, difficulty);
    for (let id = there; id < beds; id++) w.setAbsent(id, true);
    w['wave'].worked = there * DAY_TICKS;
    live(w);
    return w;
  };

  it('con uno menos siempre tiene menos, haya las parcelas que haya', () => {
    for (const difficulty of both)
      for (const beds of [2, 3, 4])
        for (let there = 2; there <= beds; there++) {
          const [less, all] = [there - 1, there].map((n) => queenOf(born(difficulty, beds, n)).maxHp);
          expect(less, `${there} de ${beds}, dificultad ${difficulty}`).toBeLessThan(all * 0.99);
        }
  });

  it('el bancal que construye el equipo no cuenta como el de otra persona', () => {
    for (const difficulty of both)
      for (const players of [1, 2, 3, 4]) {
        const w = waiting(players, difficulty);
        w.boons = [Boon.ExtraBed];
        w.plots.push(...Array.from({ length: BED_PLOTS }, emptyPlot));
        live(w);
        const without = waiting(players, difficulty);
        live(without);
        expect(queenOf(w).maxHp, `con ${players}, dificultad ${difficulty}`).toBeCloseTo(queenOf(without).maxHp);
      }
  });

  it('un equipo mayor la tiene más dura, y quien se queda con parcelas de otro, más que si nunca hubiera estado', () => {
    for (const difficulty of both)
      for (const beds of [2, 3, 4]) {
        const less = queenOf(born(difficulty, beds - 1, beds - 1)).maxHp;
        expect(queenOf(born(difficulty, beds, beds)).maxHp).toBeGreaterThan(less);
        expect(queenOf(born(difficulty, beds, beds - 1)).maxHp).toBeGreaterThan(less);
      }
  });

  it('en plena pelea baja cada vez que alguien se va, y al volver es la de antes', () => {
    for (const difficulty of both)
      for (const beds of [2, 3, 4]) {
        const w = born(difficulty, beds, beds),
          queen = queenOf(w);
        queen.hp = queen.maxHp * 0.8;
        const lives = [queen.maxHp];
        for (let id = beds - 1; id > 0; id--) {
          w.setAbsent(id, true);
          expect(queen.maxHp, `${id} de ${beds}, dificultad ${difficulty}`).toBeLessThan(lives.at(-1)!);
          expect(queen.hp / queen.maxHp).toBeCloseTo(0.8);
          lives.push(queen.maxHp);
        }
        for (let id = 1; id < beds; id++) w.setAbsent(id, false);
        expect(queen.maxHp).toBeCloseTo(lives[0]);
      }
  });
});

/** What it is like to fight her, in numbers: whoever changes one in her file has to change it here too. */
describe('sus reglas, con sus cifras', () => {
  it('una piedra de 5 le quita 2', () => {
    const { w, queen } = facing();
    w.hurtEnemy(queen, 5, 1, 0, 0, 0);
    expect(queen.maxHp - queen.hp).toBeCloseTo(2);
  });

  it('cada planta le devuelve un 8% de su vida', () => {
    const { w, queen } = eating();
    queen.hp = queen.maxHp * 0.8;
    until(w, () => queen.state === 'swallow', 4);
    expect(queen.hp / queen.maxHp).toBeCloseTo(0.88);
  });

  it('quien se la quita de la boca la deja quieta 1,2 s', () => {
    const { w, queen } = eating();
    w.hurtEnemy(queen, 20, 1, 0, 0, 0);
    const { x, y } = queen;
    let ticks = 0;
    until(w, () => {
      if (queen.state === 'reel') ticks++;
      expect([queen.x, queen.y]).toEqual([x, y]);
      return queen.state !== 'reel';
    });
    expect(ticks / sec(1)).toBeCloseTo(1.2, 1);
  });

  it('entre un golpe al suelo y el aviso del siguiente deja al menos 2,5 s', () => {
    const { w, queen } = facing(0, -90);
    const near = (state: string) => (): boolean => {
      Object.assign(w.players.get(0)!.mover, { x: queen.x + 30, y: queen.y });
      return queen.state === state;
    };
    until(w, near('slam'));
    const { tick } = w;
    until(w, near('raise'));
    expect((w.tick - tick) / sec(1)).toBeGreaterThanOrEqual(2.5);
    expect((w.tick - tick) / sec(1)).toBeLessThan(2.7);
  });

  it('cada mordisco al corazón quita 10, uno cada 1,8 s', () => {
    const { w } = facing(0, -40);
    const bites: { tick: number; took: number }[] = [];
    until(w, () => {
      if (w.events.some(({ type }) => type === Ev.HeartHurt)) bites.push({ tick: w.tick, took: BEAST.hp - w.beastHp });
      return bites.length > 2;
    });
    expect(bites.slice(0, 3).map(({ took }) => took)).toEqual([10, 10, 10]);
    expect((bites[2].tick - bites[1].tick) / sec(1)).toBeCloseTo(1.8, 1);
  });

  it('quita a los parásitos el 40% de su sitio', () => {
    const w = waiting(2);
    live(w);
    // The last night of the normal difficulty brings half of what any other would, and there are no nests in this one.
    expect(w['wave'].budget / (nightBudget(3, 2, Difficulty.Normal) * 0.5)).toBeCloseTo(0.6, 1);
  });

  it('a los 45 s suelta lo que esté comiendo, y ya no se cura', () => {
    const { w, queen } = eating();
    queen.hp = queen.maxHp * 0.8;
    w.clock = sec(45) - 2;
    until(w, () => queen.state !== 'eat', 0.2);
    expect([queen.state, w.plots[0].stage]).toEqual(['reel', Stage.Ripe]);
    expect(queen.hp / queen.maxHp).toBeCloseTo(0.8);
  });
});

describe('pasados los 45 s', () => {
  it('muerde cada vez más fuerte, y cada mordisco dice cuánto quita', () => {
    const { w } = facing(0, -40);
    w.clock = NIGHT_TICKS;
    const bites: number[] = [];
    until(
      w,
      () => {
        for (const { type, a } of w.events) if (type === Ev.HeartHurt) bites.push(a);
        expect(BEAST.hp - w.beastHp).toBeCloseTo(
          w.events.some(({ type }) => type === Ev.HeartHurt) ? bites.at(-1)! : 0,
          0,
        );
        return w.overtime >= sec(60);
      },
      70,
    );
    expect(bites[0]).toBeLessThan(12);
    expect(bites).toEqual([...bites].sort((a, b) => a - b));
    // A minute later, three times as much.
    expect(bites.at(-1)).toBeGreaterThan(28);
    expect(bites.at(-1)).toBeLessThanOrEqual(30);
  });

  it('antes no: el reloj de la noche no la enfurece', () => {
    const { w } = facing(0, -40);
    for (let i = 0; i < sec(20); i++) live(w);
    expect(w.overtime).toBe(0);
  });
});

it.each([1, 2, 3, 4])(
  'a un equipo de %i que vive de dar calabaza, sin atacarla, no le aguanta tres minutos',
  (players) => {
    let fights = 0;
    for (const seed of [500, 501, 502].map((n) => n * 7919 + 1)) {
      const { finale, hunt } = playRun(players, seed, 'aguantaReina');
      if (!finale || !hunt) continue;
      fights++;
      // Whoever gets past her still has two more last nights.
      expect(hunt.seconds ?? finale.seconds, `semilla ${seed}`).toBeLessThan(150);
    }
    expect(fights).toBeGreaterThan(0);
  },
);
