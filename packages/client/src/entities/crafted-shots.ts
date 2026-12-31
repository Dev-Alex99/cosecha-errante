import { BOMB, CORN_SHOT, Shot } from '@ce/shared';
import { play, toBlow } from '../render/clips.ts';
import type { Act, LateCards, ShotCard } from './card.ts';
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

export const CRAFTED: LateCards & { boom: Act } = {
  enemies: {},
  shots: { [Shot.OakStone]: oakStone, [Shot.RowKernel]: rowKernel, [Shot.WickBomb]: wickBomb, [Shot.Wick]: wick },
  boom: wickBoom,
};
