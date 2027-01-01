import {
  DT,
  GameHost,
  Keeper,
  decodeInput,
  encodeCommand,
  encodeInput,
  readGameCommand,
  readSaved,
  type ClientMessage,
  type PlayerInput,
  type Saved,
  type World,
} from '@ce/shared';
import type { Link } from './net.ts';
import { ofBrowser } from './storage.ts';

const noop = (): void => {};

/** The village of whoever plays alone lives in the browser, and it is only one. */
const VILLAGE_KEY = 'ce:village';

function savedIn(text: string | null): Saved | null {
  if (text === null) return null;
  try {
    const saved = readSaved(JSON.parse(text));
    if (saved) return saved;
  } catch {
    // It is broken.
  }
  // Another one is going to take its place, and somebody could still need this one.
  ofBrowser.write(`${VILLAGE_KEY}:strange`, text);
  return null;
}
/** Modo solo: la misma partida autoritativa, sin servidor. */
export class LocalLink implements Link {
  readonly waits = true;
  onMessage: Link['onMessage'] = noop;
  onSnapshot: Link['onSnapshot'] = noop;
  onStatus: Link['onStatus'] = noop;
  /** What the browser has, as far as this page knows. */
  private text = ofBrowser.read(VILLAGE_KEY);
  private readonly before = savedIn(this.text);
  private readonly host = new GameHost(1, () => (Math.random() * 2 ** 32) >>> 0, this.before);
  private readonly keeper = new Keeper();
  private acc = 0;
  /** Changes the game before each tick: see `tourOf`. */
  guide: ((world: World) => void) | null = null;

  open(name: string): void {
    const id = this.host.join(0)!;
    this.onMessage({ t: 'welcome', id, code: '', token: '', snapshotEvery: 1 });
    this.onMessage({ t: 'roster', players: [{ id, name, online: true }] });
    if (this.before) this.tell(true);
  }
  private keep(saved: Saved | null): void {
    if (!saved) return;
    const text = JSON.stringify(saved);
    // Another tab may have kept something since: it stays with the first one that did.
    const isKept = ofBrowser.read(VILLAGE_KEY) === this.text && ofBrowser.write(VILLAGE_KEY, text);
    if (isKept) this.text = text;
    this.tell(isKept);
  }
  private tell(kept: boolean): void {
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
    const command = readGameCommand(JSON.parse(encodeCommand(m)) as Record<string, unknown>);
    if (command) this.host.command(0, command);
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
