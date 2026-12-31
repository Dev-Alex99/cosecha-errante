import { $, mark } from './page.ts';
import { isKey } from './input.ts';

export interface PauseParts {
  /** Whether there is a game to stop. */
  canOpen: () => boolean;
  /** Writes what it says. */
  describe: () => void;
  openVolume: () => void;
  leave: () => void;
  /** Something that decides whether the game is stopped has just opened or closed. */
  onChange: () => void;
}

/** The menu over a game. Without a mouse it is all within reach: a dialog keeps the focus inside and then gives it back. */
export function setUpPause({ canOpen, describe, openVolume, leave, onChange }: PauseParts): void {
  const dialog = $<HTMLDialogElement>('#pause');
  addEventListener('keydown', (e) => {
    // It has already closed something smaller.
    if (!isKey('pause', e.code) || e.defaultPrevented) return;
    // Held down it would close what it has just opened.
    if (e.repeat) e.preventDefault();
    if (e.repeat || !canOpen()) return;
    // Or the browser would do it with this same press.
    e.preventDefault();
    describe();
    dialog.showModal();
    mark('open', dialog);
    onChange();
  });
  dialog.addEventListener('close', () => {
    mark('close', dialog);
    onChange();
  });
  $('#pauseVolume').onclick = () => {
    openVolume();
    onChange();
  };
  // Without the sound of the game nobody could tell how loud it is.
  $('#volume').addEventListener('close', onChange);
  $('#pauseLeave').onclick = leave;
}
