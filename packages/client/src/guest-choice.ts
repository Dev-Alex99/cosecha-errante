import { GUESTS, Guest, isHosted, type GuestId, type RosterEntry, type RunState } from '@ce/shared';
import type { Assets, ClipName } from './art/atlas.ts';
import type { LayerName } from './art/drawing.ts';
import { PLAYER_COLORS } from './art/drawings.ts';
import { CARRIED } from './entities/worn.ts';
import { $, mark } from './page.ts';
import { ofTab } from './storage.ts';

// Who each player goes as, for whoever has an inn. Each one chooses their own, and sees what the others have chosen: there
// can be two of the same, and nobody is left without theirs because somebody else was faster.

/** What each one gives and what it takes, as on the cards of the workshop. */
export const TOLD: Readonly<Record<GuestId, { name: string; gives: string; takes: string }>> = {
  [Guest.Usual]: { name: 'Como siempre', gives: '', takes: 'Sin nada a favor ni en contra.' },
  [Guest.Singer]: {
    name: GUESTS[Guest.Singer].name,
    gives: 'Si paras un segundo, cantas: cerca, nada crece ni despierta.',
    takes: 'Cantando no haces nada más.',
  },
  [Guest.Muleteer]: {
    name: GUESTS[Guest.Muleteer].name,
    gives: 'Das de comer a la bestia desde lejos.',
    takes: 'Lo que das alimenta un cuarto menos.',
  },
};

/** Those that this team can go as, if there is anything to choose. A journey under way has its own. */
export function guestsToChoose({ village, resumes }: Pick<RunState, 'village' | 'resumes'>): readonly GuestId[] {
  const hosted = Object.values(Guest).filter((guest) => isHosted(guest, village));
  return resumes || hosted.length < 2 ? [] : hosted;
}

/** Of the picture, and where the feet are in it. */
const SIDE = 36,
  FEET = { x: 16, y: 33 };
/** Milliseconds until it looks again for the drawings that had not arrived. */
const LOOKS_AGAIN = 400;
/** What this tab chose last: whoever goes back to the menu and comes in again is somebody new for the game. */
const CHOSEN = 'ce:guest';
const SOMEBODY: ClipName = 'player.restFront';
const LAYERS: readonly LayerName[] = ['legs', 'body', 'team'];

/** That player, from the front, with what that guest carries. False while some of it is still on its way. */
export function paintGuest(
  on: HTMLCanvasElement,
  assets: Pick<Assets, 'stamps'>,
  guest: GuestId,
  color: string,
): boolean {
  const g = on.getContext('2d')!;
  g.clearRect(0, 0, on.width, on.height);
  const picture = g.createImageData(SIDE, SIDE),
    tint = [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16) / 255);
  const frontOf = (at: 'back' | 'chest'): ClipName[] =>
    CARRIED[guest].filter((worn) => worn.at === at).map(({ clip }) => clip.front ?? clip.clip);
  let isWhole = true;
  for (const clip of [...frontOf('back'), SOMEBODY, ...frontOf('chest')])
    for (const layer of LAYERS) {
      const [stamp] = assets.stamps(clip, layer);
      if (!stamp) {
        isWhole &&= layer !== 'body';
        continue;
      }
      const { width, data } = stamp.picture;
      for (let i = 0; i < data.length; i += 4) {
        const x = Math.round(stamp.left) + ((i / 4) % width) + FEET.x,
          y = Math.round(stamp.top) + Math.floor(i / 4 / width) + FEET.y;
        if (data[i + 3] < 128 || x < 0 || x >= SIDE || y < 0 || y >= SIDE) continue;
        const to = 4 * (y * SIDE + x);
        for (let c = 0; c < 3; c++) picture.data[to + c] = data[i + c] * (layer === 'team' ? tint[c] : 1);
        picture.data[to + 3] = 255;
      }
    }
  g.putImageData(picture, 0, 0);
  return isWhole;
}

interface Option {
  label: HTMLElement;
  radio: HTMLInputElement;
  picture: HTMLCanvasElement;
  /** The names of the others who go as that one. */
  others: HTMLElement;
}

export class GuestChoice {
  private readonly box = document.createElement('fieldset');
  private readonly line = document.createElement('p');
  private readonly options = new Map<GuestId, Option>();
  private readonly assets: Pick<Assets, 'stamps'>;
  private readonly choose: (guest: GuestId) => void;
  private mine: GuestId | undefined;
  private color = '';
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(assets: Pick<Assets, 'stamps'>, choose: (guest: GuestId) => void) {
    this.assets = assets;
    this.choose = choose;
    const title = document.createElement('legend');
    title.textContent = 'Con quién vas';
    this.box.id = 'guests';
    this.box.hidden = true;
    this.line.setAttribute('role', 'status');
    this.box.append(title, this.line);
    $('#difficulty').before(this.box);
  }

  /** `isOpen`: whether it can be chosen now. */
  show(run: RunState, me: number, roster: readonly RosterEntry[], isOpen = true): void {
    const all = guestsToChoose(run);
    this.box.hidden = all.length === 0 || me < 0;
    if (this.box.hidden) return;
    if (all.length !== this.options.size) this.fill(all);
    const mine = run.players.find(({ id }) => id === me)?.guest ?? Guest.Usual;
    if (this.mine !== undefined && mine !== this.mine) mark('bloom');
    this.mine = mine;
    const before = all.find((guest) => String(guest) === ofTab.read(CHOSEN));
    if (isOpen && mine === Guest.Usual && before !== undefined && before !== mine) this.choose(before);
    for (const [guest, { others }] of this.options)
      others.textContent = run.players
        .flatMap((one) =>
          one.id !== me && one.guest === guest ? (roster.find(({ id }) => id === one.id)?.name ?? []) : [],
        )
        .join(', ');
    const { gives, takes } = TOLD[mine];
    this.line.textContent = gives ? `+ ${gives} − ${takes}` : takes;
    this.tell();
    if (this.color === PLAYER_COLORS[me]) return;
    this.color = PLAYER_COLORS[me];
    this.paint();
  }

  private fill(all: readonly GuestId[]): void {
    for (const { label } of this.options.values()) label.remove();
    this.options.clear();
    this.color = '';
    for (const guest of all) {
      const label = document.createElement('label'),
        radio = document.createElement('input'),
        picture = document.createElement('canvas'),
        name = document.createElement('b'),
        others = document.createElement('i');
      Object.assign(radio, { type: 'radio', name: 'guest', value: String(guest) });
      radio.addEventListener('change', () => {
        // As with the difficulty: only the server knows whether it could still be changed.
        this.tell();
        ofTab.write(CHOSEN, String(guest));
        this.choose(guest);
      });
      picture.width = picture.height = SIDE;
      const { name: text, gives, takes } = TOLD[guest];
      name.textContent = text;
      const said = Object.entries({ gives, takes }).flatMap(([side, what]) => {
        if (!what) return [];
        const small = document.createElement('small');
        small.className = side;
        small.textContent = gives ? `${side === 'gives' ? '+' : '−'} ${what}` : what;
        return small;
      });
      label.append(radio, picture, name, others, ...said);
      this.line.before(label);
      this.options.set(guest, { label, radio, picture, others });
    }
  }

  private paint(): void {
    clearTimeout(this.timer);
    let isWhole = true;
    for (const [guest, { picture }] of this.options)
      if (!paintGuest(picture, this.assets, guest, this.color)) isWhole = false;
    if (!isWhole) this.timer = setTimeout(() => this.paint(), LOOKS_AGAIN);
  }

  private tell(): void {
    for (const [guest, { radio }] of this.options) radio.checked = guest === this.mine;
  }
}
