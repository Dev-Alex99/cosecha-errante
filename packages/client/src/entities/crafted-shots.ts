import { BOMB, CORN_SHOT, Shot, TEARS, TICK_RATE } from '@ce/shared';
import { play, toBlow } from '../render/clips.ts';
import type { Act, LateCards, ShotCard } from './card.ts';
import { QUIET_SHOT } from './crops/common.ts';
import { hardKernel, kernel } from './crops/corn.ts';
import { bomb, boom } from './crops/pumpkin.ts';
import { oakStone } from './oak-stone.ts';

/** That of a tight cob: one trail joins all of them. If a harder grain goes through somebody, as that one. */
const rowKernel: ShotCard = {
  ...kernel,
  clip: play('row.grain'),
  light: { radius: 16, color: 0xffdf70, night: 0.4, halo: 0, up: 5 },
  through: hardKernel.through,
  tail: { clips: [play('row.wake'), play('row.wakeThin'), play('row.wakeEnd')], every: 0.4, life: CORN_SHOT.life },
};
const wickBomb: ShotCard = { ...bomb, clip: play('wick.fly'), arc: { ticks: BOMB.flight, height: 26 } };
/** On the ground, with the ring of what it reaches, which burns down as fast as its wick. */
const wick: ShotCard = {
  ...bomb,
  arc: undefined,
  flat: true,
  waits: true,
  clip: toBlow('wick.lies'),
  light: { radius: 52, color: 0xffb050, night: 0.8, halo: 0.6, up: 8 },
  sound: 'wick',
};
/** That of the wick reaches further than any other. */
const wickBoom: Act = { ...boom, clip: 'wick.boom' };
/** As the usual ones (crops/tears.ts), with water under them. In front of whoever is in them, those: whoever cries carries onions. */
const waterTears: ShotCard = {
  ...QUIET_SHOT,
  clip: play('soak.rain'),
  ends: { clip: toBlow('soak.lifts'), ticks: TICK_RATE * 0.8 },
  flat: true,
  sheer: 0.72,
  front: { clip: play('tears.veil'), ends: toBlow('tears.parts') },
  yields: { rx: TEARS.rx, ry: TEARS.ry, body: 0.35, front: 0.1 },
  light: { radius: 64, color: 0x9fd8ff, night: 0.55, halo: 0.05, up: 0 },
  sound: 'onionCry',
};

export const CRAFTED: LateCards & { boom: Act } = {
  enemies: {},
  shots: {
    [Shot.OakStone]: oakStone,
    [Shot.RowKernel]: rowKernel,
    [Shot.WickBomb]: wickBomb,
    [Shot.Wick]: wick,
    [Shot.WaterTears]: waterTears,
  },
  boom: wickBoom,
};
