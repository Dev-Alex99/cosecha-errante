import { Btn, GameHost, decodeInput, encodeInput, type Seeds, type ShellStats } from '@ce/shared';
import type { Act } from '../src/entities/card.ts';
import { SETS_OFF } from '../src/alerts.ts';
import type { News } from '../src/entities/pass.ts';
import { Game } from '../src/game.ts';
import type { Journey } from '../src/growth/map.ts';
import type { Hud } from '../src/hud.ts';
import type { Controls } from '../src/input.ts';
import type { FrameData } from '../src/render/moment.ts';
import type { Link } from '../src/net.ts';
import type { Cast } from '../src/render/cast.ts';
import type { View } from '../src/render/view.ts';
import type { Sight } from '../src/sight.ts';

/** All that whoever listens to the page hears of a banner. */
export const heardOf = ([text, , word]: News): string => (word ? `${word}. ${text}` : text);

/** The real Game with a real host, and a view that only remembers what it was asked to draw. */
export function table() {
  const host = new GameHost(2, () => 7);
  host.join();
  host.join();
  host.command(0, { t: 'start' });
  const drawn: (FrameData | null)[] = [];
  const shown: Act[] = [];
  const deaths: number[][] = [];
  const born: number[] = [];
  /** Who shows that a blow has landed, in order, and `shake` when the whole screen does. */
  const struck: string[] = [];
  /** What the shell has each time that it is built, and whether everybody sees how. */
  const raised: [ShellStats, boolean][] = [];
  /** The first bed each time that some open. */
  const beds: number[] = [];
  const hints: string[] = [];
  /** Whether something does not fit in the store. */
  const tight: boolean[] = [];
  const cleared: [FrameData, Sight][] = [];
  const banners: string[] = [];
  /** After which ones the map of the journey comes out. */
  const mapped: string[] = [];
  /** Where in the journey it has been told that it is. */
  const journeys: Journey[] = [];
  /** What a banner said, when it has to go away before its time. */
  const unsaid: string[] = [];
  /** What happens to the crop in the hand. */
  const marks: string[] = [];
  /** The kind of everything that is seen to happen, for the interface. */
  const told: number[] = [];
  /** Steps that the game has asked the link for, and frames that stayed as they were. */
  const asked = { updates: 0, still: 0 };
  /** Each time the interface is told to stop or to go on. */
  const held: boolean[] = [];
  /** The tick of the game each time that the interface is told that another one starts. */
  const begun: number[] = [];
  const link: Link & { waits: boolean } = {
    waits: false,
    onMessage() {},
    onSnapshot() {},
    onStatus() {},
    send() {},
    update() {
      asked.updates++;
    },
    leave: () => Promise.resolve(),
    sendInput: (i) => host.input(0, i),
  };
  const view = {
    sight: { x: -320, y: -180, scale: 2 },
    render: (_dt: number, f: FrameData | null) => void drawn.push(f && { ...f }),
    keep() {
      asked.still++;
    },
    show: (act: Act) => void shown.push(act),
    showDeath: (kind: number, x: number, y: number) => void deaths.push([kind, x, y]),
    enemyBorn: (id: number) => void born.push(id),
    enemyStruck: (kind: number) => void struck.push(`enemy ${kind}`),
    playerStruck: (id: number, mine: boolean) => void struck.push(`player ${id}`, ...(mine ? ['shake'] : [])),
    raise: (shell: ShellStats, now: boolean) => void raised.push([shell, now]),
    dim() {},
    bedsOpen: (first: number) => void beds.push(first),
    undo() {},
    changesOf: () => [],
  };
  const controls = {
    crop: 0,
    buttons: 0,
    mx: 0,
    /** Those that the keys choose among, once the game has said which. */
    carried: [] as Seeds,
    carry: (seeds: Seeds) => void (controls.carried = seeds),
    sample: () => ({ mx: controls.mx, my: 0, ax: 50, ay: 0, buttons: controls.buttons, crop: controls.crop }),
  };
  const game = new Game(
    link,
    view as unknown as View,
    view as unknown as Cast,
    {
      update(
        _s: unknown,
        _me: number,
        _crop: number,
        hint: string,
        doesNotFit: boolean,
        _barn: number,
        where: Journey,
      ) {
        journeys.push(where);
        hints.push(hint);
        tight.push(doesNotFit);
      },
      clear: (scenery: FrameData, sight: Sight) => void cleared.push([{ ...scenery }, sight]),
      banner: (...news: News) => {
        if (news[3]) mapped.push(heardOf(news));
        // Every journey starts with it, and it is not what most tests listen for.
        if (news[0] !== SETS_OFF[0]) banners.push(heardOf(news));
      },
      tip: (text: string) => void banners.push(text),
      unsay: (text: string) => void unsaid.push(text),
      begin: () => void begun.push(host.world.tick),
      hold: (on: boolean) => void held.push(on),
      hand: (moment: string) => void marks.push(moment),
      tell: (type: number) => void told.push(type),
    } as unknown as Hud,
    controls as unknown as Controls,
  );
  const deliver = (steps: number): void => {
    for (let i = 0; i < steps; i++) {
      const data = host.step()?.get(0)?.snapshot;
      if (data) link.onSnapshot(data);
      game.frame(1 / 30);
    }
  };
  /** The other player shoots: something to see and hear a moment later. */
  const shoot = (): void => {
    host.input(1, decodeInput(encodeInput({ seq: 1, mx: 0, my: 0, ax: 99, ay: 0, buttons: Btn.Fire, crop: 0 }))!);
  };
  return {
    host,
    link,
    asked,
    held,
    begun,
    game,
    controls,
    drawn,
    shown,
    deaths,
    born,
    struck,
    raised,
    beds,
    hints,
    tight,
    cleared,
    view,
    banners,
    mapped,
    journeys,
    unsaid,
    marks,
    told,
    deliver,
    shoot,
  };
}
