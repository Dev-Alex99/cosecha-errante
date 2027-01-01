import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  Boss,
  ENEMIES,
  EnemyKind,
  Ev,
  Leg,
  Phase,
  SHOTS,
  Shot,
  USUAL_SEEDS,
  type GameEvent,
  type Snapshot,
} from '@ce/shared';
import { clockText } from '../src/alerts.ts';
import { bossTip } from '../src/facing.ts';
import type { LateCards } from '../src/entities/card.ts';
import { slam } from '../src/entities/enemies/awakened-pumpkin.ts';
import { cardOf } from '../src/entities/events.ts';
import { ENEMY_CARDS, SHOT_CARDS, SLAMS, addCards } from '../src/entities/index.ts';
import { bossesToCome, onionToCome, shotsToCome } from '../src/entities/stand-in.ts';
import * as crafts from '../src/parts/crafts.ts';
import * as ember from '../src/parts/ember.ts';
import * as hunger from '../src/parts/hunger.ts';
import * as onion from '../src/parts/onion.ts';
import * as queen from '../src/parts/queen.ts';

const BOSSES = Object.values(Boss);
/** What the parts of the code bring of each boss, of the onion and of the workshop: one more boss is one more here. */
const BROUGHT: readonly LateCards[] = [...queen.cards, ember.cards, hunger.cards, onion.cards, crafts.cards];
const inOrder = (ids: string[]): number[] => ids.map(Number).toSorted((a, b) => a - b);

const night = (kind: EnemyKind, state: string): Snapshot =>
  ({
    phase: Phase.Playing,
    leg: Leg.LastNight,
    night: true,
    clock: 0.5,
    food: 50,
    enemies: new Map([[1, { kind, state }]]),
  }) as unknown as Snapshot;
const slamOf = (a: number): unknown => cardOf({ type: Ev.Slam, x: 0, y: 0, a, target: 0 } as GameEvent);

describe('la ficha de un jefe', () => {
  const all = [ENEMY_CARDS, SHOT_CARDS, SLAMS] as Record<number, unknown>[];
  let before: Record<number, unknown>[];
  // Other tests of this process may have brought them already.
  beforeEach(() => {
    before = all.map((cards) => ({ ...cards }));
    Object.assign(ENEMY_CARDS, bossesToCome, { [EnemyKind.Onion]: onionToCome });
    Object.assign(SHOT_CARDS, shotsToCome);
    for (const by of Object.keys(SLAMS)) Reflect.deleteProperty(SLAMS, by);
  });
  afterEach(() => {
    all.forEach((cards, i) => {
      for (const key of Object.keys(cards)) Reflect.deleteProperty(cards, key);
      Object.assign(cards, before[i]);
    });
  });

  it('llega con una parte del código, y con ella la de sus disparos: ninguna se queda sin llegar', () => {
    expect(inOrder(BROUGHT.flatMap(({ enemies }) => Object.keys(enemies)))).toEqual(
      inOrder([...BOSSES, EnemyKind.Brood, EnemyKind.Onion].map(String)),
    );
    expect(inOrder(BROUGHT.flatMap(({ shots = {} }) => Object.keys(shots)))).toEqual(inOrder(Object.keys(shotsToCome)));
  });

  it('hasta entonces se le ve andar haga lo que haga, y se dice que hay un jefe', () => {
    for (const kind of BOSSES) {
      const { clips, sounds, words } = ENEMY_CARDS[kind],
        states = Object.keys(ENEMIES[kind].states);
      expect(Object.keys(clips)).toEqual(states);
      expect(new Set(Object.values(clips).map(({ clip }) => clip)).size).toBe(1);
      expect(states.map((state) => sounds[state])).toEqual(states.map(() => 'silent'));
      expect(words!.comes).toEqual(['No amanece hasta que caiga', 4, ENEMIES[kind].name]);
      expect(clockText(night(kind, states[0]), 20)).toBe('Última noche · amanece cuando caiga el jefe');
      expect(states.map((state) => bossTip(night(kind, state), USUAL_SEEDS))).toEqual(states.map(() => null));
    }
    expect([slamOf(1), slamOf(100)]).toEqual([slam, slam]);
  });

  it('y lo que hay en el suelo se ve igual: nadie pisa lava invisible, ni un camino que no se avisa', () => {
    const ofOnions: number[] = [Shot.Tears, Shot.WaterTears, Shot.Sob];
    const onTheGround = Object.values(Shot).filter((kind) => 'stays' in SHOTS[kind] && !ofOnions.includes(kind));
    expect(onTheGround).not.toEqual([]);
    for (const kind of onTheGround) {
      const clip = kind === Shot.Rush ? 'rush.mark' : 'lava.pool';
      expect(SHOT_CARDS[kind]).toMatchObject({ flat: true, clip: { clip } });
    }
  });

  it('lo que avisa una cebolla despierta no espera a su parte: ni hasta dónde llega su golpe ni su charco', () => {
    const { rings, threatens, alarms } = ENEMY_CARDS[EnemyKind.Onion];
    expect(SHOT_CARDS[Shot.Sob]).toMatchObject({ flat: true, clip: { clip: 'tears.threat' } });
    // That of the workshop is as the usual one until its part arrives.
    expect(SHOT_CARDS[Shot.WaterTears]).toMatchObject({ flat: true, clip: { clip: 'tears.rain' } });
    addCards(onion.cards);
    expect(ENEMY_CARDS[EnemyKind.Onion]).toMatchObject({ rings, threatens, alarms });
    expect(SHOT_CARDS[Shot.Sob].clip.clip).toBe('tears.threat');
  });

  it('y desde entonces hace y dice lo suyo', () => {
    BROUGHT.forEach(addCards);
    expect(clockText(night(EnemyKind.NestQueen, 'walk'), 20)).toBe('Última noche · amanece cuando caiga la Reina');
    expect(bossTip(night(EnemyKind.EmberColossus, 'walk'), USUAL_SEEDS)).toMatch(/costra/);
    expect(new Set([slamOf(0), slamOf(1), slamOf(72)]).size).toBe(3);
    for (const kind of BOSSES) {
      const { clips, sounds } = ENEMY_CARDS[kind];
      expect(new Set(Object.values(clips).map(({ clip }) => clip)).size).toBeGreaterThan(5);
      expect(Object.values(sounds).some((sound) => sound !== 'silent')).toBe(true);
    }
  });
});
