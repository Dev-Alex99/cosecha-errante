import {
  DT,
  GameHost,
  Keeper,
  decodeInput,
  encodeCommand,
  encodeInput,
  isGameCommand,
  parseCommand,
  readSaved,
  type ClientMessage,
  type PlayerInput,
  type Saved,
  type World,
} from '@ce/shared';
import type { Link } from './net.ts';

const noop = (): void => {};

/** The village of whoever plays alone lives in the browser, and it is only one. */
const VILLAGE_KEY = 'ce:village';

function savedVillage(): Saved | null {
  let text: string | null = null;
  try {
    text = localStorage.getItem(VILLAGE_KEY);
    if (text === null) return null;
    const saved = readSaved(JSON.parse(text));
    if (saved) return saved;
  } catch {
    // It is broken, or the browser does not let anybody look.
  }
  // Another one is going to take its place, and somebody could still need this one.
  if (text !== null) write(`${VILLAGE_KEY}:strange`, text);
  return null;
}
function write(key: string, text: string): boolean {
  try {
    localStorage.setItem(key, text);
    return true;
  } catch {
    return false;
  }
}

/** Modo solo: la misma partida autoritativa, sin servidor. */
export class LocalLink implements Link {
  readonly waits = true;
  onMessage: Link['onMessage'] = noop;
  onSnapshot: Link['onSnapshot'] = noop;
  onStatus: Link['onStatus'] = noop;
  private readonly before = savedVillage();
  private readonly host = new GameHost(1, () => (Math.random() * 2 ** 32) >>> 0, this.before);
  private readonly keeper = new Keeper();
  /** Whether the last thing that had to be written is. Null if there has been nothing. */
  private kept: boolean | null = null;
  private acc = 0;
  /** Changes the game before each tick: see `tourOf`. */
  guide: ((world: World) => void) | null = null;

  open(name: string): void {
    const id = this.host.join()!;
    this.onMessage({ t: 'welcome', id, code: '', token: '', snapshotEvery: 1 });
    this.onMessage({ t: 'roster', players: [{ id, name, online: true }] });
    if (this.before) this.tell(true);
  }
  private keep(saved: Saved | null): void {
    if (saved) this.tell(write(VILLAGE_KEY, JSON.stringify(saved)));
  }
  private tell(kept: boolean): void {
    if (this.kept === kept) return;
    this.kept = kept;
    this.onMessage({ t: 'village', code: '', kept });
  }
  /** The page may not come back. */
  putAway(): void {
    this.keep(this.keeper.atTheEnd(this.host.world));
  }
  sendInput(i: PlayerInput): void {
    this.host.input(0, decodeInput(encodeInput(i))!);
  }
  send(m: ClientMessage): void {
    // Through the same check as on the server, so that what works alone also works there.
    const command = parseCommand(encodeCommand(m));
    if (command && command !== 'outdated' && isGameCommand(command)) this.host.command(0, command);
  }
  update(dt: number): void {
    this.acc = Math.min(this.acc + dt, DT * 5);
    while (this.acc >= DT) {
      this.acc -= DT;
      this.guide?.(this.host.world);
      const out = this.host.step()?.get(0);
      this.keep(this.keeper.after(this.host.world));
      if (!out) continue;
      if (out.run) this.onMessage({ t: 'run', run: out.run });
      this.onSnapshot(out.snapshot);
    }
  }
  async leave(): Promise<void> {
    this.putAway();
  }
}
