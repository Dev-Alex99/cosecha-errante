import { CROPS, USUAL_SEEDS, type CropKind, type Seeds } from '@ce/shared';
import { CROP_CARDS } from './entities/index.ts';
import { Blossom } from './growth/limbs.ts';
import { GOLD } from './growth/pieces.ts';
import type { Icons } from './icons.ts';
import { mark } from './page.ts';

interface Slot {
  box: HTMLElement;
  count: HTMLElement;
  flower: Blossom;
  /** Null until it is said. */
  units: number | null;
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
    seeds.forEach((crop, i) => this.slots.set(crop, this.slotOf(crop, i + 1)));
  }

  private slotOf(crop: CropKind, key: number): Slot {
    const box = document.createElement('div'),
      count = document.createElement('b'),
      label = document.createElement('small');
    box.className = 'slot';
    label.textContent = `${key} · ${CROPS[crop].weapon}`;
    box.append(this.icons.make(CROP_CARDS[crop].pickup.lie.clip, 16), count, label);
    this.box.append(box);
    return { box, count, flower: new Blossom(box, 0, 8, GOLD, 7), units: null };
  }
}
