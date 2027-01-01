import { BIOME_PACKS, PACKS } from './art/drawing.ts';
import { keepPack } from './art/packs.ts';
import { keepCode } from './code.ts';
import { CODE_NAMES, OF_THE_SCENE } from './coming.ts';
import { Later } from './download.ts';

/**
 * What the rest of the journey may need, brought beforehand for whoever plays without the server that gave them the page.
 * A room ends with its server, so whoever is in one always finds the files of their version there. Whoever plays alone
 * goes on when a newer version is published, which takes them away: what was not asked for by then would never come.
 *
 * What tells the scene that opens the game is not part of any journey.
 *
 * It only fills what the browser keeps: nothing is run, decoded or sent to the graphics card until it is needed.
 */
export class Reserve {
  private readonly code = new Later(
    CODE_NAMES.filter((name) => name !== 'entrance'),
    keepCode,
  );
  private readonly drawings = new Later(
    [...PACKS, ...BIOME_PACKS].filter((name) => !OF_THE_SCENE.some((one) => one === name)),
    keepPack,
  );

  constructor(onGone: () => void) {
    this.code.onGone = this.drawings.onGone = onGone;
  }

  /** One file after another. It can be said as often as wanted. First the code, which weighs little and says the most. */
  async fill(): Promise<void> {
    await this.code.load();
    await this.drawings.load();
  }
}
