import { $, mark } from './page.ts';
import { isKey } from './input.ts';

/** The dialog with the volumes, which arrive with the sound: see volumes.ts. It opens with its key, and the game goes on meanwhile, or from a menu. Returns what opens it. */
export function setUpVolume(isPlaying: () => boolean): () => void {
  const dialog = $<HTMLDialogElement>('#volume');
  const open = (): void => {
    if (dialog.open) return;
    dialog.showModal();
    mark('open', dialog);
  };
  dialog.addEventListener('close', () => mark('close', dialog));
  $('#openVolume').onclick = open;
  addEventListener('keydown', (e) => {
    if (isKey('volume', e.code) && isPlaying() && !e.repeat) open();
  });
  // The arrows move the slider, not the farmer.
  dialog.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (isKey('volume', e.code)) dialog.close();
  });
  return open;
}
