import type { ClipName } from '../art/atlas.ts';
import { play, type Clip } from '../render/clips.ts';
import type { Light } from '../render/lights.ts';

// What there is on the shell and around it that nobody plays with.

export const SOIL = { dry: 'land.dry', wet: 'land.wet' } as const satisfies Record<string, ClipName>;
/** They pass by. */
export const LANDSCAPE = ['land.tree', 'land.tree', 'land.boulder'] as const satisfies readonly ClipName[];

interface Lantern {
  clips: Readonly<Record<'out' | 'lit', Clip>>;
  light: Light;
  /** In the order in which they are lit, from the mouth of the beast backwards. */
  places: readonly { x: number; y: number }[];
}
export const lantern: Lantern = {
  clips: { out: play('land.lantern'), lit: play('land.lit') },
  light: { radius: 60, color: 0xffcd90, night: 0.75, halo: 0, up: 14 },
  places: [
    { x: 236, y: -30 },
    { x: 160, y: -34 },
    { x: 160, y: 104 },
    { x: 48, y: -104 },
    { x: 48, y: 104 },
    { x: -56, y: -104 },
    { x: -56, y: 104 },
    { x: -168, y: -36 },
    { x: -168, y: 40 },
  ],
};
