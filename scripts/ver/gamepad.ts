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
