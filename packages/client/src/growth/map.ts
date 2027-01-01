import {
  BIOMES,
  BUILDINGS,
  DAY_TICKS,
  Leg,
  Phase,
  RUINS,
  TICK_RATE,
  isStop,
  type BiomeId,
  type RunState,
  type Snapshot,
  type Village,
} from '@ce/shared';
import { isNew } from '../learnt.ts';
import {
  FLOORS,
  HILL,
  MAP,
  SCENES,
  WALKS,
  boss,
  hill,
  journey,
  landAt,
  peopled,
  village,
  villageAt,
  walked,
  type Rebuilt,
} from './journey.ts';
import type { Growth } from './brush.ts';
import { cornerOf, Living, adorn, isCalm, still } from './living.ts';
import { walker } from './pieces.ts';

export type Journey = Pick<RunState, 'lands' | 'stretch' | 'village'>;
/** `part`: how far the beast is in the land where it is, from 0 to 1. */
interface Where extends Journey {
  leg: Leg;
  part: number;
  /** Seconds until the night falls on the way. */
  light: number;
}

/** In seconds: how long it takes to come out, when the beast sets off, how long it walks, how long all of it is seen and how long the map takes to go. */
const GROWS = 0.9,
  SETS_OFF = 0.8,
  WALK = 2.6,
  LASTS = 6.5,
  GOES = 0.4;

/** Only what can be rebuilt today counts. */
function rebuiltOf({ works }: Village): Rebuilt {
  const all = Object.values(BUILDINGS).reduce((sum, { levels }) => sum + levels.length, 0),
    done = Object.values(works).reduce((sum, { level }) => sum + level, 0);
  return done === 0 ? 'ruins' : done < all ? 'half' : 'whole';
}

const namesOf = (lands: readonly BiomeId[], stretch: number): HTMLElement => {
  const names = document.createElement('ol');
  names.append(
    ...lands.map((biome, i) => {
      const name = document.createElement('li');
      name.textContent = BIOMES[biome].name;
      name.style.setProperty('--at', String(landAt(i)));
      name.classList.toggle('here', i === stretch);
      if (i === stretch) name.ariaCurrent = 'step';
      return name;
    }),
  );
  return names;
};

/** Whoever guarded the pass has fallen once the beast goes down to the village. */
const pictureOf = (where: Where): Growth =>
  journey(where.lands, where.stretch + Number(isStop(where)), rebuiltOf(where.village));

/** What the end of the journey is drawn with: see apart.ts. */
const PIECES = { FLOORS, HILL, MAP, SCENES, boss, hill, village, rebuiltOf };
export type Pieces = typeof PIECES;

/** The map of the journey, with the beast on it. Its names are text of the page. */
export class JourneyMap {
  readonly pieces = PIECES;
  private growing: Living[] = [];
  private timer = 0;
  /** What is seen in it: those lands, and the beast there. */
  private lands: readonly BiomeId[] = [];
  private at = 0;
  /** Where it is copied, and with which lands. */
  private copied: { place: HTMLElement; lands: readonly BiomeId[] } | null = null;
  private readonly where: Where = { lands: [], stretch: 0, village: RUINS, leg: Leg.Road, part: 0, light: 0 };
  private readonly beast = document.createElement('u');
  private readonly box: HTMLElement;

  constructor(box: HTMLElement) {
    this.box = box;
    this.beast.append(still(walker()));
  }

  /** For the prints of the cards, which come with another part of the code. */
  readonly peoples = peopled;

  /** Where the beast is now. In every frame. */
  see({ phase, leg, progress, clock }: Pick<Snapshot, 'phase' | 'leg' | 'progress' | 'clock'>, journey: Journey): void {
    const { where } = this;
    where.lands = journey.lands;
    where.village = journey.village;
    where.stretch = phase === Phase.Won ? journey.lands.length : journey.stretch;
    where.leg = leg;
    where.part = leg === Leg.Road ? progress : 1;
    where.light = leg === Leg.Road ? ((1 - clock) * DAY_TICKS) / TICK_RATE : Infinity;
    if (this.isOut && where.lands !== this.lands) this.again();
    if (this.copied && where.lands !== this.copied.lands) this.copy(this.copied.place);
  }
  /** The team has voted for another order while they look at it. */
  private again(): void {
    const { where, lands } = this;
    this.lands = where.lands;
    if (lands.every((land, i) => land === where.lands[i])) return;
    adorn(() => {
      const map = new Living(pictureOf(where)),
        [, flowers] = this.growing;
      this.growing = [map, flowers];
      this.put(where, this.at, [map.el, flowers.el]);
      this.leaveIn(LASTS);
      map.sprout(GROWS);
    });
  }
  private leaveIn(seconds: number): void {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.hide(), seconds * 1000);
  }

  /** The same in another place, whole: with the game stopped nothing grows. In a room it goes on, and so does the vote. */
  copy(place: HTMLElement): void {
    const { where } = this,
      { lands, stretch, part, leg } = where;
    if (lands.length === 0) return;
    this.copied = { place, lands };
    const at =
      stretch >= lands.length
        ? MAP.width - 10
        : isStop(where)
          ? leg === Leg.Village
            ? villageAt(stretch)
            : landAt(stretch) + WALKS.to
          : landAt(stretch) + WALKS.from + (WALKS.to - WALKS.from) * part;
    adorn(() => new JourneyMap(place).put(where, at, [pictureOf(where), walked(at)].map(still)));
  }

  /**
   * It grows, and then the beast walks to where it is from the place before, and what it leaves behind comes into flower.
   * Says whether it has come out. There may be no room for it: it leaves alone what is read in the corners, the first thing
   * that the beast ever teaches and the letters of the night.
   */
  cross(): boolean {
    const { where } = this,
      { lands, stretch, light } = where;
    if (lands.length === 0 || light < LASTS + 2 * GOES || (stretch === 0 && isNew())) return false;
    if (!this.hasRoom) return false;
    const stops = isStop(where);
    const from = stops ? landAt(stretch) + WALKS.to : stretch > 0 ? villageAt(stretch - 1) : WALKS.enters,
      to = stops ? villageAt(stretch) : landAt(stretch) + WALKS.from;
    return (
      adorn(() => {
        const [map, flowers] = [pictureOf(where), walked(to, from)].map((growth) => new Living(growth));
        this.growing = [map, flowers];
        this.put(where, to, [map.el, flowers.el]);
        this.leaveIn(LASTS);
        map.sprout(GROWS);
        flowers.sprout(WALK, SETS_OFF);
        if (!isCalm())
          this.beast.animate([{ translate: `calc(${from - to} * var(--px)) 0` }, { translate: '0 0' }], {
            duration: WALK * 1000,
            delay: SETS_OFF * 1000,
            // As the flowers come out: see `Living`.
            easing: 'cubic-bezier(0.5, 1, 0.89, 1)',
            fill: 'backwards',
          });
        return true;
      }) === true
    );
  }

  private get hasRoom(): boolean {
    const pixel = parseFloat(getComputedStyle(this.box).getPropertyValue('--px')) || 2;
    // On a phone it would be over the ruins, and the pause has it too.
    if (isStop(this.where) && document.body.classList.contains('touch')) return false;
    return MAP.width * pixel <= innerWidth - 2 * cornerOf(pixel);
  }
  /** The window has changed with it there: it is of another size by itself, and goes if it no longer fits. */
  fit(): void {
    if (this.isOut && !this.hasRoom) this.hide();
  }

  /** Whether it is over the game now. */
  get isOut(): boolean {
    return this.timer !== 0;
  }
  hide(): void {
    if (this.timer === 0) return;
    clearTimeout(this.timer);
    this.timer = 0;
    for (const one of this.growing) one.turn(false, GOES);
    this.growing = [];
    this.box.classList.remove('show');
  }
  /** At once. */
  drop(): void {
    if (!this.isOut) return;
    this.hide();
    this.box.replaceChildren();
  }

  private put(where: Where, at: number, pictures: readonly HTMLCanvasElement[]): void {
    this.beast.style.setProperty('--at', String(Math.round(at)));
    this.box.replaceChildren(...pictures, this.beast, namesOf(where.lands, isStop(where) ? -1 : where.stretch));
    this.lands = where.lands;
    this.at = at;
    this.box.classList.add('show');
  }
}
