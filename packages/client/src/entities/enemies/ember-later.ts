import type { EnemyKind, StateOf } from '@ce/shared';
import { RAMPS, colour } from '../../art/palette.ts';
import { rnd, type Fx } from '../../render/fx.ts';
import type { Flash } from '../../render/lights.ts';
import type { Act, EnemyCard } from '../card.ts';
import { emberColossus, emberSlam } from './ember-colossus.ts';

// Of the Rescoldo, what the game can do without until it arrives: nobody who opens the game waits for it.

type State = StateOf<typeof EnemyKind.EmberColossus>;

const LAVA = colour(RAMPS.lava[3]),
  ASH = colour(RAMPS.ash[4]);
/** It is as useful when the ground already swells: whoever was reading something else still has time. */
const LAVA_TIP = 'Llama a la lava: cosecha ese bancal, o deja que lo que ha crecido despierte de golpe';
const DUST = colour(RAMPS.basalt[4]);
const LANDS: Flash = { radius: 130, color: 0xffb46a, night: 1, halo: 0.1, up: 0, seconds: 0.35 };
const FIRE = colour(RAMPS.lava[4]),
  SMOKE = colour(RAMPS.ash[1]);
const embers = (fx: Fx, x: number, y: number): void => fx.puff(x, y - 30, LAVA, 2, 40, -70);
/** Its chimneys never stop, and lava drips from it. Before a blow, sparks go up with the smoke. */
function fumes(fx: Fx, x: number, y: number, strain: number): void {
  const at = x + rnd(-20, 20);
  fx.add('px', at, y - 88, { vx: rnd(-9, 9), vy: -20, g: -6, life: 1.1, from: 0.4, to: 1, alpha: 0.45, tint: SMOKE });
  fx.add('px', x + rnd(-36, 40), y - rnd(8, 44), { vy: 8, g: 190, life: 0.5, from: 0.7, to: 0.35, tint: LAVA });
  if (Math.random() >= strain) return;
  const up = { vx: rnd(-34, 34), vy: rnd(-90, -40), g: 70, life: rnd(0.4, 0.9), from: 0.6, to: 0.15 };
  fx.add('px', x + rnd(-38, 38), y - rnd(0, 70), { ...up, tint: Math.random() < 0.5 ? FIRE : LAVA });
}
const slag = (fx: Fx, x: number, y: number): void => fx.puff(x, y - 40, ASH, 3, 60, 90);

/** In each phase it walks in its own way, and always with the same weight: in its clips it falls twice in each turn. */
const WALKS = { state: ['walk', 'flow', 'burn'], from: 5, every: 18 } as const;

const later: Pick<EnemyCard<State>, 'treads' | 'vigour' | 'words' | 'goesOn'> = {
  treads: {
    ...WALKS,
    show(fx, x, y) {
      fx.jolt(1.4);
      fx.puff(x - 30, y + 14, DUST, 3, 34, 60);
      fx.puff(x + 26, y + 14, DUST, 3, 34, 60);
    },
    sound: 'emberStep',
  },
  vigour: {
    dims: 72,
    gathers: { radius: 120, color: 0xff8a3c, night: 0.5, halo: 0.18, up: 34 },
    strains: { climb: 0.3, glow: 0.7, crack: 0.6, shed: 0.9, pour: 0.6, open: 1, spent: 0.2, kindle: 0.8 },
    lands: { second: true, third: true, spent: true },
    sheds: fumes,
  },
  words: {
    quiet: true,
    comes: ['No amanece hasta que caiga', 4, 'El Rescoldo'],
    rages: ['¡El Rescoldo se aviva!', 2.4],
    name: 'el Rescoldo',
    tips: {
      walk: 'Las piedras rebotan en su costra. El chile la pone al rojo; las plantas despiertas la pisotean',
      glow: '¡Al rojo! Una calabaza le arranca una placa entera',
      stoke: LAVA_TIP,
      pour: LAVA_TIP,
      burn: 'Tiene el corazón al aire: las plantas despiertas le hacen casi el doble, pero remátalo tú',
      first: 'Tres golpes seguidos: tras el primero, métete dentro',
    },
  },
  goesOn: { glow: embers, shed: slag, crack: slag, open: slag, spent: embers, burn: embers },
};
const slam: Pick<Act, 'show'> = {
  show(fx, x, y, reach) {
    fx.jolt(9);
    fx.flash(x, y, LANDS);
    const many = Math.round(reach / 6);
    for (let i = 0; i < many; i++) {
      const turn = (i / many) * Math.PI * 2,
        cos = Math.cos(turn),
        sin = Math.sin(turn);
      const tint = i % 3 ? DUST : LAVA;
      fx.puff(x + cos * reach * 0.92, y + sin * reach * 0.92, tint, 2, 46, 120);
      // Stones that jump out of what opens.
      const jump = { vx: cos * 34, vy: rnd(-150, -70), g: 420, life: rnd(0.45, 0.7), from: rnd(0.6, 1.5), to: 0.5 };
      fx.add('px', x + cos * rnd(10, 50), y + 14 + sin * rnd(6, 30), { ...jump, tint });
    }
  },
};

/** Its card and that of its blow say all from now on. */
export function completeEmber(): void {
  Object.assign(emberColossus, later);
  Object.assign(emberSlam, slam);
}
