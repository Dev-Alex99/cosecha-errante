import type { BuildingDef } from '../defs.ts';

// Those that nobody can rebuild yet (issue #166): each one gets a file of its own, with its levels, when its turn comes.

export const inn: BuildingDef = {
  name: 'Posada',
  at: { x: 716, y: -34 },
  walls: { left: 675, right: 760, top: -72, bottom: -48 },
  levels: [],
};
