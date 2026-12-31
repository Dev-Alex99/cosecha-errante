import {
  DT,
  GameHost,
  decodeInput,
  encodeCommand,
  encodeInput,
  isGameCommand,
  parseCommand,
  type ClientMessage,
  type PlayerInput,
  type World,
} from '@ce/shared';
import type { Link } from './net.ts';

const noop = (): void => {};

/** Modo solo: la misma partida autoritativa, sin servidor. */
export class LocalLink implements Link {
  readonly waits = true;
  onMessage: Link['onMessage'] = noop;
  onSnapshot: Link['onSnapshot'] = noop;
  onStatus: Link['onStatus'] = noop;
  private readonly host = new GameHost(1, () => (Math.random() * 2 ** 32) >>> 0);
  private acc = 0;
  /** Changes the game before each tick: see `tourOf`. */
  guide: ((world: World) => void) | null = null;

  open(name: string): void {
    const id = this.host.join()!;
    this.onMessage({ t: 'welcome', id, code: '', token: '', snapshotEvery: 1 });
    this.onMessage({ t: 'roster', players: [{ id, name, online: true }] });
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
      if (!out) continue;
      if (out.run) this.onMessage({ t: 'run', run: out.run });
      this.onSnapshot(out.snapshot);
    }
  }
  async leave(): Promise<void> {}
}
