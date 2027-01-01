import { CROPS, USUAL_SEEDS, type CropKind, type Seeds } from '@ce/shared';
import { CROP_CARDS } from './entities/index.ts';
import { Blossom } from './growth/limbs.ts';
import { GOLD } from './growth/pieces.ts';
import type { Icons } from './icons.ts';
import { cropName, onNames } from './input.ts';
import { mark } from './page.ts';

interface Slot {
  box: HTMLElement;
  count: HTMLElement;
  label: HTMLElement;
  flower: Blossom;
  /** Null until it is said. */
  units: number | null;
}

/** With a gamepad no crop has a button of its own, and what gets to it is drawn apart: see pad/pad.css. */
function said(crop: CropKind, at: number): string {
  const { weapon } = CROPS[crop],
    key = String(at + 1);
  return cropName(at) === key ? `${key} · ${weapon}` : weapon;
}

/** The crops that the beast carries, each one with the number of its key and what is left of it. */
export class Slots {
  private seeds: Seeds = [];
  private readonly slots = new Map<number, Slot>();
  private hand: number | null = null;
  private readonly box: HTMLElement;
  private readonly icons: Icons;

  constructor(box: HTMLElement, icons: Icons) {
    this.box = box;
    this.icons = icons;
    // Until somebody says otherwise, and it leaves its place in the window taken.
    this.carry(USUAL_SEEDS);
    onNames(() => this.seeds.forEach((crop, i) => (this.slots.get(crop)!.label.textContent = said(crop, i))));
  }

  show(seeds: Seeds, stock: readonly number[], hand: number): void {
    if (seeds.join() !== this.seeds.join()) this.carry(seeds);
    for (const [crop, slot] of this.slots) {
      const { box, count, units: before } = slot,
        units = stock[crop];
      if (units === before) continue;
      slot.units = units;
      count.textContent = String(units);
      box.classList.toggle('none', units === 0);
      if (before !== null) mark(units > before ? 'gain' : 'spend', box);
    }
    if (hand === this.hand) return;
    this.hand = hand;
    for (const [crop, { box, flower }] of this.slots) {
      box.classList.toggle('on', crop === hand);
      flower.open(crop === hand);
    }
  }

  /** On that crop, if it is not one of those at home. */
  mark(moment: 'choose' | 'denied' | 'last', crop: number): void {
    const slot = this.slots.get(crop);
    if (slot) mark(moment, slot.box);
  }

  private carry(seeds: Seeds): void {
    this.seeds = seeds;
    this.hand = null;
    this.slots.clear();
    this.box.replaceChildren();
    seeds.forEach((crop, i) => this.slots.set(crop, this.slotOf(crop, i)));
  }

  private slotOf(crop: CropKind, at: number): Slot {
    const box = document.createElement('div'),
      count = document.createElement('b'),
      label = document.createElement('small');
    box.className = 'slot';
    label.textContent = said(crop, at);
    box.append(this.icons.make(CROP_CARDS[crop].pickup.lie.clip, 16), count, label);
    this.box.append(box);
    return { box, count, label, flower: new Blossom(box, 0, 8, GOLD, 7), units: null };
  }
}
