import { READ, isAsleep, sleepFor } from '../asleep.ts';
import { INK, RAMPS } from '../art/palette.ts';
import { dice, toPixel } from '../growth/brush.ts';
import { ease, mix } from '../hill/curves.ts';
import { $ } from '../page.ts';

// Everybody sleeps from the village to the next land. In the dark, the beast half opens an eye, blinks, and out of its
// pupil comes the land where it has got to.

/** In its pixels: the picture, how far its lids reach from the middle, and how far the skin around it is seen. */
const WIDE = 172,
  HIGH = 120;
const LIDS = { x: 60, up: 37, down: 29 } as const,
  SKIN = { x: 84, y: 58 } as const,
  IRIS = 38,
  PUPIL = { x: 9, y: 27 } as const;
/** Seconds since they fell asleep in which it comes out of the dark. */
const COMES = [0.32, 0.6] as const;
/** Seconds since they fell asleep: it half opens its eye, shuts it and opens it whole. */
const PEEPS = [0.5, 0.78] as const,
  SHUTS = [0.94, 1.03] as const,
  OPENS = [1.07, 1.3] as const;
/** How open it is the first time. */
const HALF = 0.5;
/** When the land starts to come out of it, if it has got there by then, and how long it takes. Until `READ`, most of it. */
const LOOKS = 1.3,
  GROWS = 0.62;
/** The server already says that nobody sleeps, and the beast, which is seen a little later, has not got there yet. */
const LATE = 0.3;
/** After having got there, before anything can be seen: see `DARK`, in beast.ts. */
const SETTLES = 0.3;

const { hide, corn, pumpkin, straw } = RAMPS;
const SKINS = hide.slice(0, 4).map(toPixel),
  GLOW = [pumpkin[1], pumpkin[2], corn[2], corn[3], straw[4]].map(toPixel),
  DIM = [pumpkin[0], pumpkin[1], pumpkin[1], pumpkin[2], corn[2]].map(toPixel),
  BLACK = toPixel(INK);

/** From 0 to 1, how open its eye is. */
export const opennessAt = (since: number): number =>
  since < SHUTS[1] ? HALF * ease(since, ...PEEPS) * (1 - ease(since, ...SHUTS)) : ease(since, ...OPENS);

/** What does not change: its iris, in light and under the lid, and the skin around it. */
function paint(): { eye: Uint32Array; shade: Uint32Array; skin: Uint32Array } {
  const eye = new Uint32Array(WIDE * HIGH),
    shade = new Uint32Array(WIDE * HIGH),
    skin = new Uint32Array(WIDE * HIGH);
  for (let i = 0; i < eye.length; i++) {
    const x = (i % WIDE) - WIDE / 2 + 0.5,
      y = Math.floor(i / WIDE) - HIGH / 2 + 0.5,
      grain = (((x ^ y) & 1) - 0.5) * 0.5;
    const far = Math.hypot(x, y) / IRIS,
      ray = dice(Math.round((Math.atan2(y, x) + Math.PI) * 9)) - 0.5;
    const isPupil = (x / PUPIL.x) ** 2 + (y / PUPIL.y) ** 2 < 1,
      tone = Math.max(0, Math.min(4, Math.round(4.3 - far * 3.4 + ray * 1.5 + grain)));
    eye[i] = isPupil || far > 1.06 ? BLACK : GLOW[tone];
    shade[i] = isPupil || far > 1.06 ? BLACK : DIM[tone];
    // It shines where the light would fall, up and to the left.
    if ((x + 15) ** 2 / 30 + (y + 13) ** 2 / 20 < 1) eye[i] = shade[i] = toPixel(straw[4]);
    const out = Math.hypot(x / SKIN.x, y / SKIN.y),
      lit = 3.4 - out * 3.6 - (y / SKIN.y) * 0.9 + grain * 1.6 + (dice(x >> 3, y >> 2) - 0.5) * 0.45;
    if (out < 1 && lit > 0) skin[i] = SKINS[Math.min(3, Math.floor(lit))];
  }
  return { eye, shade, skin };
}

export class BigEye {
  readonly el = document.createElement('canvas');
  private readonly g: CanvasRenderingContext2D | null;
  private readonly image = new ImageData(WIDE, HIGH);
  private readonly pixels = new Uint32Array(this.image.data.buffer);
  private readonly painted = paint();
  /** Since they fell asleep, in seconds. Null if nobody has. */
  private since: number | null = null;
  /** When the land comes out of it. */
  private looks = LOOKS;
  private openness = -1;
  /** Since nobody sleeps any more, in seconds. */
  private up = 0;

  constructor() {
    this.el.width = WIDE;
    this.el.height = HIGH;
    this.g = this.el.getContext('2d');
  }

  /** `awake`: seconds since the beast got to another land. */
  step(dt: number, awake: number): void {
    const place = $('#asleep');
    if (this.since === null) {
      if (!isAsleep()) return;
      this.since = 0;
      this.looks = LOOKS;
      this.up = 0;
      place.append(this.el);
    }
    this.since += dt;
    const { since } = this,
      isHere = awake <= since;
    this.up = isAsleep() ? 0 : this.up + dt;
    if (!isHere && this.up > LATE) {
      // Something else has happened, and nobody left.
      this.rest();
      return;
    }
    if (!isHere || awake < SETTLES) this.looks = Math.max(this.looks, since + (isHere ? SETTLES - awake : SETTLES));
    const grows = ease(since, this.looks, this.looks + GROWS);
    sleepFor(Math.max(0, this.looks + READ - since) * 1000);
    if (isHere && grows >= 1) {
      this.rest();
      place.classList.add('gone');
      return;
    }
    place.classList.remove('gone');
    place.classList.toggle('eye', isHere);
    this.el.style.opacity = ease(since, ...COMES).toFixed(2);
    this.open(Math.round(opennessAt(since) * 40) / 40);
    const px = Math.max(1, Math.round(Math.min(innerWidth / 640, innerHeight / 360) * 2) / 2),
      far = Math.hypot(innerWidth, innerHeight) * 0.56;
    const set = (name: string, much: number): void => place.style.setProperty(`--${name}`, `${much.toFixed(1)}px`);
    set('px', px);
    set('rx', mix(0, PUPIL.x * px, Math.min(1, grows * 8)) + (far - PUPIL.x * px) * grows ** 2);
    set('ry', mix(0, PUPIL.y * px, Math.min(1, grows * 8)) + (far - PUPIL.y * px) * grows ** 2);
  }

  private rest(): void {
    this.since = null;
    this.openness = -1;
    this.el.remove();
    $('#asleep').classList.remove('eye');
  }

  private open(openness: number): void {
    if (openness === this.openness) return;
    this.openness = openness;
    const { pixels, painted } = this;
    pixels.set(painted.skin);
    for (let column = 0; column < WIDE; column++) {
      const x = column - WIDE / 2 + 0.5,
        bend = 1 - (x / LIDS.x) ** 2;
      if (bend <= 0) continue;
      // Shut, both lids meet a little under the middle.
      const meet = HIGH / 2 + 9 * bend,
        top = Math.round(mix(meet, HIGH / 2 - LIDS.up * bend, openness)),
        end = Math.round(mix(meet, HIGH / 2 + LIDS.down * bend, openness));
      for (let row = top - 2; row <= end + 1; row++) {
        const i = row * WIDE + column,
          isLid = row < top || row >= end;
        pixels[i] = isLid ? BLACK : row < top + 6 * bend ? painted.shade[i] : painted.eye[i];
      }
    }
    this.g?.putImageData(this.image, 0, 0);
  }
}
