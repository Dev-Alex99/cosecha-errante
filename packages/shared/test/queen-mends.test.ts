import { describe, expect, it } from 'vitest';
import {
  ENEMIES,
  EnemyKind,
  FIRST_REIGN,
  LAST_REIGN,
  Nest,
  NO_OWNER,
  sec,
  type Enemy,
  type World,
} from '../src/index.ts';
import { bare, facing, live, until } from './queen-scene.ts';

const { mends } = FIRST_REIGN;
/** Where her first two parts end. */
const [FIRST, SECOND] = FIRST_REIGN.steps.map(([part]) => part);
const WARNS = ENEMIES[EnemyKind.NestQueen].states.mend.ticks!;

/** In her gown, hurt, and with that many ticks to go until she has been left alone for long enough. */
function hurt(part = 0.5, short = 1): { w: World; queen: Enemy } {
  const { w, queen } = facing(-200, -60);
  const lost = FIRST_REIGN.steps.filter(([left]) => part <= left).length;
  Object.assign(queen, { hp: queen.maxHp * part, brood: lost, dx: sec(60), alone: mends!.alone - short });
  return { w, queen };
}
/** A person takes that part of her life. */
const hit = (w: World, queen: Enemy, part: number, by = 0): void =>
  w.hurtEnemy(queen, part * queen.maxHp + 3, 1, 0, 0, by);

describe('si nadie la ataca, la Reina del nido se rehace', () => {
  it('avisa durante dos segundos y solo entonces recupera vida', () => {
    const { w, queen } = hurt();
    until(w, () => queen.state === 'mend', 1);
    for (let i = 0; i < WARNS; i++) {
      expect(queen.hp / queen.maxHp).toBeCloseTo(0.5);
      live(w);
    }
    expect(queen.state).toBe('walk');
    expect(queen.hp / queen.maxHp).toBeCloseTo(0.5 + mends!.part);
    // Nothing else comes of it.
    expect(w.enemies.filter(({ kind }) => kind === Nest.Brood)).toEqual([]);
  });

  it('hasta que pasa el plazo, no', () => {
    const { w, queen } = hurt(0.5, sec(5));
    for (let i = 0; i < sec(4.8); i++) live(w);
    expect(queen.state).not.toBe('mend');
    until(w, () => queen.state === 'mend', 1);
  });

  it('el rato que pasa escondida, cuando no se la puede atacar, no cuenta', () => {
    const { w, queen } = hurt(0.5, sec(8));
    const { alone } = queen;
    Object.assign(queen, { state: 'dive', age: 0, dx: 0 });
    until(w, () => queen.state !== 'dive' && queen.state !== 'climb', 6);
    expect(queen.alone - alone).toBeLessThan(5);
  });

  it('vuelve a contar desde el principio', () => {
    const { w, queen } = hurt(0.45);
    until(w, () => queen.state === 'mend', 1);
    until(w, () => queen.state !== 'mend', 3);
    for (let i = 0; i < mends!.alone - 5; i++) {
      live(w);
      expect(queen.state).not.toBe('mend');
    }
    until(w, () => queen.state === 'mend', 1);
  });

  it('recupera también las partes que había perdido, y hay que volver a quitárselas', () => {
    const { w, queen } = hurt(SECOND - 0.05);
    expect(queen.brood).toBe(2);
    until(w, () => queen.state === 'mend', 1);
    until(w, () => queen.state === 'walk', 3);
    expect(queen.brood).toBe(0);
    hit(w, queen, 0.3);
    expect([queen.state, queen.brood]).toEqual(['dive', 1]);
    expect(queen.hp / queen.maxHp).toBeCloseTo(FIRST);
  });

  it('nunca tiene más vida de la que traía', () => {
    const { w, queen } = hurt(0.9);
    until(w, () => queen.state === 'mend', 1);
    until(w, () => queen.state === 'walk', 3);
    expect(queen.hp).toBe(queen.maxHp);
  });

  it('entera no tiene nada que rehacer', () => {
    const { w, queen } = hurt(1);
    for (let i = 0; i < sec(3); i++) {
      live(w);
      expect(queen.state).not.toBe('mend');
    }
  });
});

describe('atacarla lo impide', () => {
  it('el primer golpe de alguien, por flojo que sea, le arranca lo nuevo', () => {
    const { w, queen } = hurt();
    until(w, () => queen.state === 'mend', 1);
    const { hp } = queen;
    hit(w, queen, 0.001);
    expect(queen.state).toBe('torn');
    until(w, () => queen.state === 'walk', 2);
    expect(queen.hp).toBeLessThan(hp);
    expect(queen.alone).toBeLessThan(sec(2));
  });

  it('una planta despierta no lo corta', () => {
    const { w, queen } = hurt();
    until(w, () => queen.state === 'mend', 1);
    hit(w, queen, 0.01, NO_OWNER);
    expect(queen.state).toBe('mend');
  });

  it('antes de que empiece, cada golpe lo retrasa según lo que le quita', () => {
    const { w, queen } = hurt();
    const { alone } = queen;
    hit(w, queen, mends!.minds / 4);
    expect(queen.alone).toBeCloseTo(alone - mends!.alone / 4);
    hit(w, queen, mends!.minds);
    expect(queen.alone).toBe(0);
    queen.alone = alone;
    hit(w, queen, 0.02, NO_OWNER);
    expect(queen.alone).toBe(alone);
  });
});

describe('el fuego que le prende alguien es un ataque: su vestido es de papel', () => {
  const lit = (queen: Enemy, seconds: number, by = 0): void =>
    void Object.assign(queen, { burn: sec(seconds), lastHitBy: by });

  it('mientras arde no empieza a rehacerse', () => {
    const { w, queen } = hurt();
    lit(queen, 1);
    while (queen.burn > 0) {
      live(w);
      expect(queen.state).not.toBe('mend');
    }
    // What has burnt sets the wait back.
    until(w, () => queen.state === 'mend', 14);
  });

  it('tampoco delante de un equipo, a cuya Reina el fuego le quita poco', () => {
    const { w, queen } = hurt();
    Object.assign(queen, { hp: 5000, maxHp: 10_000 });
    lit(queen, 3);
    for (let i = 0; i < sec(2); i++) {
      live(w);
      expect(queen.state).not.toBe('mend');
    }
    // As soon as it goes out, she does.
    until(w, () => queen.state === 'mend', 1.2);
  });

  it('si empieza a arder a mitad, se corta como con un golpe', () => {
    const { w, queen } = hurt();
    until(w, () => queen.state === 'mend', 1);
    lit(queen, 1);
    live(w);
    expect(queen.state).toBe('torn');
    expect(queen.alone).toBe(0);
  });

  it('lo que le quema cuenta igual que lo que le quita un golpe', () => {
    const { w, queen } = hurt(0.5, sec(3));
    const { alone, hp } = queen,
      ticks = 10;
    lit(queen, 1);
    for (let i = 0; i < ticks; i++) live(w);
    expect(queen.alone).toBeCloseTo(alone + ticks - ((hp - queen.hp) / queen.maxHp / mends!.minds) * mends!.alone, 3);
  });

  it('el que no es de nadie no cuenta', () => {
    const { w, queen } = hurt();
    lit(queen, 5, NO_OWNER);
    until(w, () => queen.state === 'mend', 1);
    until(w, () => queen.state !== 'mend', 3);
    expect(queen.state).toBe('walk');
  });
});

it('por mucho que lleve sin que la ataquen, un 6% de su vida pone la espera a cero', () => {
  const { w, queen } = hurt(0.5, 0);
  // Whole, she has nothing to mend.
  Object.assign(queen, { hp: queen.maxHp, brood: 0 });
  for (let i = 0; i < sec(30); i++) live(w);
  expect(queen.alone).toBe(mends!.alone);
  hit(w, queen, mends!.minds);
  expect(queen.alone).toBe(0);
});

it('sin su vestido ya no se rehace', () => {
  const { w, queen } = bare();
  queen.alone = mends!.alone;
  for (let i = 0; i < sec(6); i++) {
    live(w);
    expect(queen.state).not.toBe('mend');
  }
});

it('la que vuelve al final del viaje no se rehace', () => {
  expect(LAST_REIGN.mends).toBeNull();
});
