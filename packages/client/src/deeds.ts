import { Deed, type PlayerView } from '@ce/shared';
import { aimByte } from './entities/aim.ts';
import type { Act } from './entities/card.ts';
import { deedCard } from './entities/player.ts';
import { createDeed, deedAt, type FrameData } from './render/moment.ts';

/** Who makes the sound of a song: numbers that no enemy has, nor any input. */
const VOICES = 1e6;

/** What the others do, and this player when the server did something that was not expected, such as getting up. */
export class DeedNews {
  /** When each player started the last thing they were seen doing. */
  private readonly started = new Map<number, number>();
  private readonly singing = new Set<number>();
  private readonly deed = createDeed();

  forget(): void {
    this.started.clear();
    this.singing.clear();
  }

  /** `show`: something has just been started. With `maker`, it lasts until they do something else, and then `hush` says so. */
  tell(
    f: FrameData,
    show: (act: Act, p: PlayerView, aim: number, maker?: number) => void,
    hush: (maker: number) => void,
  ): void {
    for (const p of f.b.players) {
      const { deed, crop, start } = deedAt(f, p, this.deed),
        sings = deed === Deed.Sing;
      if (!sings && this.singing.delete(p.id)) hush(VOICES + p.id);
      const known = this.started.get(p.id);
      this.started.set(p.id, start);
      // Whoever was already here when this player came in did it before.
      if (known === undefined || start <= known) continue;
      const card = deedCard(deed, crop);
      if (sings) this.singing.add(p.id);
      if (card) show(card, p, aimByte(p.aim), sings ? VOICES + p.id : undefined);
    }
  }
}
