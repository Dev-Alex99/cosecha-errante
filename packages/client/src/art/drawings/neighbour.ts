import type { EntityDrawing } from '../drawing.ts';
import { SIZE, WORK, X, Y, clipsOf } from '../village/neighbours.ts';

// Those who come back to the village as it is rebuilt.

const { walk: masonWalk, stand: masonStand, cheer: masonCheer } = clipsOf('mason');
const { walk: childWalk, stand: childStand, cheer: childCheer } = clipsOf('child');
const { walk: bakerWalk, stand: bakerStand, cheer: bakerCheer } = clipsOf('baker');
const { walk: millerWalk, stand: millerStand, cheer: millerCheer } = clipsOf('miller');
const { walk: innkeeperWalk, stand: innkeeperStand, cheer: innkeeperCheer } = clipsOf('innkeeper');

const drawing: EntityDrawing = {
  pack: 'village',
  size: SIZE,
  feet: { x: X, y: Y },
  clips: {
    masonWalk,
    masonStand,
    masonCheer,
    masonWork: WORK.mason,
    childWalk,
    childStand,
    childCheer,
    bakerWalk,
    bakerStand,
    bakerCheer,
    millerWalk,
    millerStand,
    millerCheer,
    millerWork: WORK.miller,
    innkeeperWalk,
    innkeeperStand,
    innkeeperCheer,
  },
};
export default drawing;
