import type { BuildingDef } from '../defs.ts';
import { Building, type BuildingId } from '../ids.ts';
import { granary } from './granary.ts';
import { lookout } from './lookout.ts';
import { inn } from './ruins.ts';
import { seedhouse } from './seedhouse.ts';
import { workshop } from './workshop.ts';

// Apart from the rest of the registry, which needs movement.ts: that one has to know where the buildings stand.

export const BUILDINGS: Readonly<Record<BuildingId, BuildingDef>> = {
  [Building.Granary]: granary,
  [Building.Seedhouse]: seedhouse,
  [Building.Workshop]: workshop,
  [Building.Inn]: inn,
  [Building.Lookout]: lookout,
};
export const isBuilding = (id: unknown): id is BuildingId => typeof id === 'number' && id in BUILDINGS;
