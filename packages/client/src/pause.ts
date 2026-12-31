import { $, mark, openDialog } from './page.ts';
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

/** `ifYouGo`: what whoever plays alone leaves behind. Null in a room. */
export function pauseText(difficulty: string, ifYouGo: string | null, code: string, connected: boolean): string {
  const at = `Dificultad ${difficulty.toLowerCase()}`;
  if (ifYouGo !== null) return `${at}.\nLa partida te espera. ${ifYouGo}`;
  return `Sala ${code} · ${at}.\n${
    connected
      ? 'Mientras miras este menú no te mueves y pueden herirte. Si sales, dejas tu sitio libre.'
      : 'Sin conexión no se puede avisar a la sala: si sales, tu sitio puede tardar en quedar libre.'
  }`;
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
    openDialog(dialog);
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
