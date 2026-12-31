import {
  Building,
  CROPS,
  Crop,
  Stage,
  USUAL_SEEDS,
  asked,
  inOrder,
  openedBy,
  type CropKind,
  type PlotView,
  type RosterEntry,
  type RunState,
  type Seeds,
  type Village,
} from '@ce/shared';
import { chooses } from './difficulty.ts';
import { CROP_CARDS } from './entities/index.ts';
import type { Icons } from './icons.ts';
import { $, mark } from './page.ts';

// Which crops the beast carries, for whoever has a seedhouse. One touch says which one stays at home, and the one that was
// there takes its place: there are always as many as there have to be, and nothing is left half chosen.

/** What the beast gets from each one, next to the name of its shot, and what is lost of both if it stays at home. */
const TOLD: Readonly<Record<CropKind, { beast: string; without: string }>> = {
  [Crop.Corn]: { beast: 'alimenta', without: 'Sin maíz no hay ráfagas de granos, ni comida fácil para la bestia.' },
  [Crop.Chili]: { beast: 'le da prisa', without: 'Sin chile no hay fuego de cerca, ni prisa para la bestia.' },
  [Crop.Pumpkin]: { beast: 'la cura', without: 'Sin calabaza no hay bombas, ni nada que cure a la bestia.' },
  [Crop.Onion]: {
    beast: 'riega y calma',
    without: 'Sin cebolla no hay nube que los frene, ni llanto que riegue los bancales.',
  },
};

/** Those that this team can carry, if there is anything to choose. A journey under way has its own. */
export const seedsToChoose = ({ village, resumes }: Pick<RunState, 'village' | 'resumes'>): readonly CropKind[] => {
  const opened = openedBy(village);
  return resumes || opened.length === 0 ? [] : [...USUAL_SEEDS, ...opened];
};
/** Without that one. Also what cannot be finished at the village, if there is any of it left. */
export function whatIsLost(home: CropKind, village: Village): string {
  const waits = Object.values(Building).some((id) => {
    const { needs, has } = asked(village, id, home);
    return has < needs;
  });
  return `${TOLD[home].without}${waits ? ` Las obras que piden ${CROPS[home].name.toLowerCase()} esperan.` : ''}`;
}
/** With that one at home, and whichever was there in its place. */
export const leaving = (all: readonly CropKind[], home: CropKind): Seeds =>
  inOrder(all.filter((crop) => crop !== home));

/** What the beast is going to carry is seen in its beds until it sets off. */
export class Sown {
  private seeds: Seeds = [];
  private beds: readonly PlotView[] = [];

  /** None: they are as they are. */
  sow(seeds: Seeds): void {
    this.seeds = seeds;
    this.beds = [];
  }

  /** In each frame. */
  in(plots: readonly PlotView[]): readonly PlotView[] {
    if (this.seeds.length === 0) return plots;
    if (this.beds.length !== plots.length)
      this.beds = plots.map((plot, i) => ({ ...plot, stage: Stage.Ripe, crop: this.seeds[i % this.seeds.length] }));
    return this.beds;
  }
}

export class SeedChoice {
  private readonly box = document.createElement('fieldset');
  private readonly title = document.createElement('legend');
  private readonly line = document.createElement('p');
  private readonly fruits = new Map<CropKind, { label: HTMLElement; radio: HTMLInputElement; beast: HTMLElement }>();
  private readonly icons: Icons;
  private readonly choose: (seeds: Seeds) => void;
  private readonly beds: Pick<Sown, 'sow'>;
  private home: CropKind | undefined;

  constructor(icons: Icons, beds: Pick<Sown, 'sow'>, choose: (seeds: Seeds) => void) {
    this.icons = icons;
    this.beds = beds;
    this.choose = choose;
    this.box.id = 'seeds';
    this.box.hidden = true;
    this.line.setAttribute('role', 'status');
    this.box.append(this.title, this.line);
    $('#difficulty').before(this.box);
  }

  show(run: RunState, me: number, roster: readonly RosterEntry[]): void {
    const all = seedsToChoose(run),
      { mine, name } = chooses(run, me, roster);
    this.box.hidden = all.length === 0;
    this.beds.sow(this.box.hidden ? [] : run.seeds);
    if (this.box.hidden) return;
    if (all.length !== this.fruits.size) this.fill(all);
    const home = all.find((crop) => !run.seeds.includes(crop));
    // Also for whoever only looks.
    if (this.home !== undefined && home !== this.home) mark('bloom');
    this.home = home;
    this.box.disabled = !mine;
    this.title.textContent = mine ? 'Semillas · toca la que se queda en casa' : `Semillas · las elige ${name}`;
    this.line.textContent = home === undefined ? '' : whatIsLost(home, run.village);
    this.tell();
  }

  private fill(all: readonly CropKind[]): void {
    for (const { label } of this.fruits.values()) label.remove();
    this.fruits.clear();
    for (const crop of all) {
      const label = document.createElement('label'),
        radio = document.createElement('input'),
        name = document.createElement('b'),
        shot = document.createElement('small'),
        beast = document.createElement('small');
      Object.assign(radio, { type: 'radio', name: 'seeds', value: String(crop) });
      radio.addEventListener('change', () => {
        // As with the difficulty: only the server knows whether it could still be changed.
        this.tell();
        this.choose(leaving(all, crop));
      });
      name.textContent = CROPS[crop].name;
      shot.textContent = CROPS[crop].weapon;
      label.append(radio, this.icons.make(CROP_CARDS[crop].pickup.lie.clip, 16), name, shot, beast);
      this.line.before(label);
      this.fruits.set(crop, { label, radio, beast });
    }
  }

  private tell(): void {
    for (const [crop, { radio, beast }] of this.fruits) {
      radio.checked = crop === this.home;
      beast.textContent = radio.checked ? 'se queda' : TOLD[crop].beast;
    }
  }
}
