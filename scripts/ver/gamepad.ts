import type { Page } from 'puppeteer-core';
import { Pad } from '../../packages/client/src/pad/pads.ts';

// A gamepad that is not there, as Chrome would tell of it. Nobody has tried the game with a real one: see
// wiki/environment/never-tested.md. The three run in the page.

/** What the browser would tell of it. */
interface Fake {
  id: string;
  mapping: string;
  connected: boolean;
  axes: number[];
  buttons: { value: number; pressed: boolean }[];
}
declare global {
  interface Window {
    fake: Fake | null;
  }
}

/** Before anything else, or at least before the first one: there is none. */
export function noGamepad(): void {
  window.fake = null;
  const all: (Gamepad | null)[] = [null, null, null, null];
  navigator.getGamepads = () => {
    all[0] = window.fake as Gamepad | null;
    return all;
  };
  // Of all the windows that the tests open at once, only one can have it.
  document.hasFocus = () => true;
}

/** As browsers do: nobody knows of it until one of its buttons goes down. */
export function plugGamepad(id: string, mapping: string): void {
  const buttons = Array.from({ length: 17 }, () => ({ value: 0, pressed: false }));
  window.fake = { id, mapping, connected: true, axes: [0, 0, 0, 0], buttons };
  dispatchEvent(Object.assign(new Event('gamepadconnected'), { gamepad: window.fake }));
}

export function unplugGamepad(): void {
  const gamepad = window.fake!;
  window.fake = null;
  dispatchEvent(Object.assign(new Event('gamepaddisconnected'), { gamepad }));
}

/** Who plays with it. */
export class Player {
  readonly page: Page;
  constructor(page: Page) {
    this.page = page;
  }
  plug(id = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e)', mapping = 'standard'): Promise<void> {
    return this.page.evaluate(plugGamepad, id, mapping);
  }
  unplug(): Promise<void> {
    return this.page.evaluate(unplugGamepad);
  }
  /** Takes the mouse instead. */
  async leave(): Promise<void> {
    await this.page.mouse.move(700, 300);
    await this.page.mouse.move(600, 300, { steps: 4 });
    await this.page.waitForSelector('body:not(.pad)');
  }
  /** With the part already there: it is another frame that says so. */
  async ready(): Promise<void> {
    await this.page.waitForFunction(() => document.querySelector('#padFoot') !== null);
    await this.tap(Pad.Select);
    await this.page.waitForSelector('body.pad');
  }
  down(...buttons: number[]): Promise<void> {
    return this.hold(buttons, [1]);
  }
  up(...buttons: number[]): Promise<void> {
    return this.hold(buttons, [0]);
  }
  /** One after another, each for as little as it can be: on a busy machine, letting go in another call comes so late that it repeats itself. */
  async tap(...buttons: number[]): Promise<void> {
    for (const button of buttons) await this.hold([button], [1, 0]);
  }
  private hold(buttons: number[], values: number[]): Promise<void> {
    return this.page.evaluate(
      async (buttons, values) => {
        for (const value of values) {
          for (const b of buttons) window.fake!.buttons[b] = { value, pressed: value > 0 };
          // Until the game has looked at it, and has done what it says.
          for (let i = 0; i < 2; i++) await new Promise((done) => requestAnimationFrame(done));
        }
      },
      buttons,
      values,
    );
  }
  sticks(lx: number, ly: number, rx = 0, ry = 0): Promise<void> {
    return this.page.evaluate((axes) => void (window.fake!.axes = axes), [lx, ly, rx, ry]);
  }
}
