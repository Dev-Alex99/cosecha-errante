import { TICK_RATE } from '@ce/shared';
import type { Assets, ClipName } from '../art/atlas.ts';
import { lengthOf } from '../art/timeline.ts';
import { Colossus, THIN, type Person } from '../hill/colossus.ts';
import { LANDS, MORNING, type Land } from '../hill/country.ts';
import { chance, ease, mix } from '../hill/curves.ts';
import { LIES, NECK, PACE, SPEED, STANDS } from '../hill/poise.ts';
import { Loose } from './loose.ts';
import { EYE, fallsAt, lift, trembles } from './poise.ts';
import { CUTS, MOMENTS, through, type Shot } from './script.ts';

// The hill that gets up, and the three lands that it goes through.

/** Who takes care of what grows there. */
const PEOPLE: readonly Person[] = [
  { x: -136, color: 0xf2a33c, flip: 1 },
  { x: -30, color: 0x5fa9d3, flip: 1 },
  { x: 74, color: 0xe893ad, flip: -1 },
];

const landOf = (shot: Shot): Land => (shot === 'fire' || shot === 'ice' || shot === 'forest' ? LANDS[shot] : MORNING);
/** How much land has gone by in those seconds of its walk. */
const gone = (seconds: number): number => seconds * SPEED;
/** Where it already is when it starts to be seen. */
const STARTS = 40;

export class Side extends Colossus {
  private readonly loose: Loose;

  constructor(assets: Assets, calm: boolean) {
    super(assets, calm, PEOPLE);
    this.loose = new Loose(this.kit, this.puffs, this.over);
  }

  /** All that is seen at that moment, on a screen of that size. */
  draw(shot: Shot, time: number, width: number, height: number): void {
    this.aim(shot, time);
    const land = landOf(shot),
      walks = shot === 'fire' || shot === 'ice' || shot === 'forest',
      past = walks ? gone(time - CUTS.forest) + STARTS : 0;
    const here = walks ? past - gone(CUTS[shot] - CUTS.forest) - STARTS : 0;
    this.stage(land, time, this.calm ? 0 : trembles(time), past, here, width, height);
    this.drawBeast(time, walks, land);
    this.loose.drawBirds(shot, time);
    const cut = time < (CUTS.fire + CUTS.ice) / 2 ? CUTS.fire : CUTS.ice;
    this.country.cover((cut - time) / 0.2, this.window);
  }

  private aim(shot: Shot, time: number): void {
    const k = through(shot, time),
      soft = k * k * (3 - 2 * k);
    const eye = NECK.x + EYE.x;
    if (shot === 'eye') this.lookAt(mix(eye - 10, eye - 4, k), mix(-40, -34, k), mix(4.6, 5.2, k));
    else if (shot === 'leg') this.lookAt(mix(230, 236, k), mix(-62, -78, soft), mix(3, 2.7, k));
    else if (shot === 'rises') {
      const far = ease(time, CUTS.rises, MOMENTS.stands + 0.3);
      this.lookAt(mix(150, 48, far), mix(-96, -122, far), mix(2.3, 1.36, far));
    } else if (shot === 'forest') this.lookAt(mix(212, 190, k), -112, 1.24);
    else if (shot === 'fire') this.lookAt(mix(430, 400, k), -98, mix(1.52, 1.46, k));
    else if (shot === 'ice') this.lookAt(mix(-150, -120, k), -116, mix(1.3, 1.2, k));
    else this.lookAt(mix(-10, 26, k), -96, mix(1.5, 1.62, k));
  }

  private drawBeast(time: number, walks: boolean, land: Land): void {
    const { breaksOut } = MOMENTS,
      { kit, loose, puffs } = this;
    puffs.begin();
    const ticks = Math.max(0, time - CUTS.forest) * TICK_RATE * PACE,
      cycle = lengthOf(kit.assets.clip('limb.walk').timeline);
    const step = (ticks / cycle) * Math.PI * 4;
    if (walks) this.lean(STANDS + Math.sin(step) * 3, STANDS + Math.sin(step + 1.4) * 3);
    else this.lean(lift(false, time), lift(true, time));
    this.tread(walks ? ticks : null, land.dust);
    if (!walks && time >= breaksOut) this.reach('limb.out', (time - breaksOut) * TICK_RATE);
    this.drawHead(time, walks, step);
    this.drawCrest(time);
    this.berm.visible = !walks;
    if (walks) {
      for (const { s } of this.slopes) s.visible = false;
      for (const { s } of this.tufts) s.visible = false;
      for (const { s } of this.mounds) s.visible = false;
      loose.rest();
      puffs.rest();
      return;
    }
    // The grass that hid it comes off from its head backwards, faster and faster.
    for (const { s, x } of this.slopes) {
      const falls = fallsAt(x),
        since = Math.max(0, time - falls);
      s.visible = since < 1.6;
      s.y = -LIES + Math.round(330 * since * since);
    }
    for (const { s, x } of this.tufts) {
      s.visible = time > fallsAt(x);
      s.position.set(Math.round(x - THIN / 2), 1 - s.height);
    }
    for (const { s, x } of this.mounds) {
      const since = Math.max(0, time - (MOMENTS.heaves + 0.1 + chance(Math.round(x / 40), 3) * 0.2));
      s.visible = since < 1.4;
      s.position.set(NECK.x + 8, -LIES - NECK.asleep + NECK.y + Math.round(230 * since * since));
    }
    loose.throwEarth(time);
    loose.raise(time, land.dust);
  }

  private drawHead(time: number, walks: boolean, step: number): void {
    const { opens, stands, calls } = MOMENTS,
      { assets } = this.kit;
    if (walks) this.nod('beast.walk', ((step / (Math.PI * 4)) % 1) * lengthOf(assets.clip('beast.walk').timeline));
    else if (time >= calls && time < calls + lengthOf(assets.clip('beast.go').timeline) / TICK_RATE)
      this.nod('beast.go', (time - calls) * TICK_RATE);
    else if (time >= opens) this.nod(time < stands - 1 ? 'beast.brace' : 'beast.rest', (time - opens) * TICK_RATE);
    else this.nod('beast.doze', 0);
  }

  protected override doneBy(i: number, time: number): ClipName {
    const { heaves, stands, calls } = MOMENTS;
    if (time > heaves && time < stands + 0.5) return 'farmhand.holds';
    if (time > calls + 0.8 && time < CUTS.forest) return 'player.cheer';
    return i === 1 ? 'player.restFront' : 'player.rest';
  }
}
