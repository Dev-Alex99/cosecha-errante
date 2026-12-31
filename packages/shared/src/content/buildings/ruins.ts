import type { BuildingDef } from '../defs.ts';

// Those that nobody can rebuild yet (issue #166): each one gets a file of its own, with its levels, when its turn comes.

export const seedhouse: BuildingDef = {
  name: 'Semillero',
  at: { x: 632, y: 158 },
  walls: { left: 593, right: 670, top: 122, bottom: 144 },
  levels: [],
};
export const workshop: BuildingDef = {
  name: 'Taller',
  at: { x: 850, y: 20 },
  walls: { left: 805, right: 891, top: -16, bottom: 8 },
  levels: [],
};
export const inn: BuildingDef = {
  name: 'Posada',
  at: { x: 716, y: -34 },
  walls: { left: 675, right: 760, top: -72, bottom: -48 },
  levels: [],
};
/** On the head of the old beast, where nobody gets to. */
export const lookout: BuildingDef = { name: 'Mirador', at: { x: 890, y: 34 }, walls: null, levels: [] };
