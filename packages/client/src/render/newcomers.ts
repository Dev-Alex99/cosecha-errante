import type { PlayerView } from '@ce/shared';

/** Where whoever comes into a room climbs on: over the neck of the beast, from where its road goes to the heart. */
export const CLIMBS = 268;
/** Units per second. They come running. */
const PACE = 140;

/** Before the game starts, those who come in walk to their place. For the game they are there from the first moment. */
export class Newcomers {
  /** When each one came, in seconds, by their number. `NaN` for whoever is not there. */
  private readonly since: number[] = [];
  private isFirst = true;

  /** In each frame, before asking for any. Those who were there before `me` are already in their places. */
  look(players: readonly PlayerView[], me: number, time: number): void {
    for (const { id } of players)
      if (Number.isNaN(this.since[id] ?? NaN)) this.since[id] = this.isFirst && id !== me ? -Infinity : time;
    for (let id = 0; id < this.since.length; id++) if (!players.some((one) => one.id === id)) this.since[id] = NaN;
    this.isFirst = false;
  }

  /** How far they still are from their place, which is at `x`. */
  left(id: number, x: number, time: number): number {
    return Math.max(0, CLIMBS - x - (time - this.since[id]) * PACE);
  }
}
