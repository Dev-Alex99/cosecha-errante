import type { Cue } from '../sound/audio.ts';

/** The bramble that grows around what somebody with wild seeds watered. Its drawings come later: render/brambles.ts. */
export const BRAMBLE = { sound: 'thorns' } as const satisfies { sound: Cue };
