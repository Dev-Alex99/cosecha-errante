import { Difficulty, type RunState } from '@ce/shared';
import { DIFFICULTIES } from './difficulty.ts';
import type { Hud } from './hud.ts';
import { $, mark, openDialog } from './page.ts';
import { isKey } from './input.ts';
import { lacks, settle } from './learnt.ts';

export interface PauseParts {
  /** Whether there is a game to stop. */
  canOpen: () => boolean;
  /** Writes what it says. */
  describe: () => void;
  openVolume: () => void;
  leave: () => void;
  /** The beast has something to teach again, or nothing. */
  onGuide: () => void;
  /** Something that decides whether the game is stopped has just opened or closed. */
  onChange: () => void;
}

/** What it says. `village`: what whoever plays alone leaves behind, and how to come back to it. */
export function tellPause(
  map: Hud['map'],
  run: RunState | null,
  code: string,
  village: { readonly ifYouGo: string; readonly wayBack: string },
  isAlone: boolean,
  connected: boolean,
): void {
  map?.copy($('#pauseMap'));
  const at = `Dificultad ${DIFFICULTIES[run?.difficulty ?? Difficulty.Normal].name.toLowerCase()}`;
  const warning = connected
    ? 'Mientras miras este menú no te mueves y pueden herirte. Si sales, dejas tu sitio libre.'
    : 'Sin conexión no se puede avisar a la sala: si sales, tu sitio puede tardar en quedar libre.';
  $('#pauseTitle').textContent = isAlone ? 'Pausa' : 'La partida sigue';
  $('#pauseText').textContent = isAlone
    ? `${at}.\nLa partida te espera. ${village.ifYouGo}`
    : `Sala ${code} · ${at}.\n${warning}`;
  $('#pauseVillage').textContent = village.wayBack;
  $('#pauseVillage').hidden = village.wayBack === '';
}

/** The menu over a game. Without a mouse it is all within reach: a dialog keeps the focus inside and then gives it back. */
export function setUpPause({ canOpen, describe, openVolume, leave, onGuide, onChange }: PauseParts): void {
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
  const guide = $('#pauseGuide');
  const nameGuide = (): string => (guide.textContent = lacks() ? 'Quitar la guía' : 'Repetir la guía');
  dialog.addEventListener('beforetoggle', nameGuide);
  guide.onclick = () => {
    settle(lacks());
    nameGuide();
    onGuide();
  };
}
