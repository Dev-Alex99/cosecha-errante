import { $ } from './page.ts';
import type { Player } from './sound/player.ts';
import type { Cue, Volume } from './sound/sounds.ts';

/** What each one is called, and what is heard when it is moved, to know how loud it is. The music is already playing. */
const NAMES: Readonly<Record<Volume, { text: string; sample: Cue }>> = {
  music: { text: 'Música', sample: 'silent' },
  effects: { text: 'Efectos', sample: 'pickup' },
  interface: { text: 'Botones', sample: 'accept' },
};

/** What there is to move, once the sound has arrived. Until then, the dialog says that it has not. */
export function showVolumes(player: Player): void {
  $('#volumes').replaceChildren();
  for (const which of player.usedVolumes()) {
    const label = document.createElement('label'),
      slider = document.createElement('input');
    Object.assign(slider, { type: 'range', name: which, min: '0', max: '100', step: '5' });
    slider.value = String(player.volumeOf(which) * 100);
    slider.addEventListener('input', () => player.setVolume(which, slider.valueAsNumber / 100));
    slider.addEventListener('change', () => player.play(NAMES[which].sample, {}));
    label.append(NAMES[which].text, slider);
    $('#volumes').append(label);
  }
}
