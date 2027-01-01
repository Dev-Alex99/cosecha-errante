import { ARENA_RX, HILL } from '@ce/shared';
import { gameScale } from './framing.ts';

/** What it shows from far: the whole beast, with its head, its tail and some land around. */
export const WHOLE = { x: 46, width: 900, height: 480 } as const;
/** No screen shows more than this: beyond it, nothing stands on the land. */
const MOST = { width: 1400, height: 740 } as const;
/** Seconds to move away, to stay there and to come back. */
const AWAY = { out: 1.2, stays: 6.5, back: 1.4 } as const;
/** What it stays at a pass, where the beast first looks at the sun, until it lies down beside the village. */
const AT_A_PASS = 10.5;
/** Then, the middle of the screen: between its shell and the back of the other one. */
const AT_THE_VILLAGE = (ARENA_RX + HILL.x) / 2 - 120;

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** CSS pixels per unit from far. A whole number of pixels of the canvas, unless that is much further: see `gameScale`. */
export function farScale(width: number, height: number, resolution: number): number {
  const fit = Math.min(width / WHOLE.width, height / WHOLE.height) * resolution,
    least = Math.max(width / MOST.width, height / MOST.height) * resolution;
  const whole = Math.floor(fit);
  const far = whole >= Math.max(fit * 0.8, least) ? whole : Math.max(fit, least);
  return Math.min(far / resolution, gameScale(width, height, resolution));
}

/** When the beast gets to another biome, the camera moves away for a moment to show it whole. The game goes on. */
export class Outing {
  /** Where the middle of the screen is then. */
  middle: number = WHOLE.x;
  readonly scale = farScale;
  private stays: number = AWAY.stays;
  private time = Infinity;

  /** `there`: it is already far, as nobody has seen it go. */
  start(atPass = false, there = false): void {
    this.stays = atPass ? AT_A_PASS : AWAY.stays;
    this.time = there ? AWAY.out : 0;
  }

  /**
   * How far it is, from 0 to 1. `goesOn`: there is still something to see. `waits`: there is something to see from here
   * first. `comes`: how much of the village has come.
   */
  step(dt: number, goesOn: boolean, waits = false, comes = 0): number {
    this.middle = WHOLE.x + (AT_THE_VILLAGE - WHOLE.x) * smooth(comes);
    const { stays } = this,
      { out, back } = AWAY,
      ends = out + stays + back;
    if (this.time >= ends || (waits && this.time === 0)) return 0;
    this.time += dt;
    if (!goesOn && this.time < out + stays) {
      // From where it is. It may not have got far.
      const reached = Math.min(1, this.time / out);
      this.time = ends - back * reached;
    }
    if (this.time >= ends) return 0;
    return smooth(Math.min(1, this.time / out, (ends - this.time) / back));
  }
}
