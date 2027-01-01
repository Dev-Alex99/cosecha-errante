import type { CropKind, FeatId, RunState } from '@ce/shared';
import { wornBy, type Worn } from '../entities/worn.ts';
import { pose, type Stance } from './clips.ts';
import { Figure } from './figure.ts';
import type { Scene } from './layers.ts';

interface Piece {
  worn: Worn;
  figure: Figure;
}

/** Where the hat is on whoever stands still, from their feet. What they carry moves with it. */
const HAT = { x: -0.5, y: -22.5 };
/** Further than this it is no longer on their head: they hold it, or it lies on the ground. */
const OFF = 8;

/** Between the layers of a body there is less than this: see `OVER` in figure.ts. */
const OVER = 0.01,
  UNDER = -0.01;

/** What is seen on each player of the upgrades of the workshop and of who they go as: everybody knows who has which. */
export class Gear {
  /** By player. */
  private readonly all = new Map<number, Piece[]>();
  private readonly hat = { x: 0, y: 0 };
  private readonly scene: Scene;
  private players: RunState['players'] = [];
  private crowned: { hats: readonly FeatId[]; count: number } | null = null;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  wear(players: RunState['players']): void {
    this.players = players;
    this.dress();
  }
  /** What the group has just won is worn by the first ones, whatever they had chosen: see `Honours`. */
  crown(hats: readonly FeatId[] | null, count: number): void {
    this.crowned = hats && { hats, count };
    this.dress();
  }
  private dress(): void {
    const { crowned } = this,
      players = crowned
        ? this.players.map((p, i) => (i < crowned.count ? { ...p, hat: crowned.hats[i % crowned.hats.length] } : p))
        : this.players;
    for (const id of this.all.keys()) if (!players.some((p) => p.id === id)) this.drop(id);
    for (const one of players) {
      const { id } = one,
        wanted = wornBy(one),
        has = this.all.get(id) ?? [];
      if (wanted.length === has.length && wanted.every((worn, i) => worn === has[i].worn)) continue;
      this.drop(id);
      const { layers, assets } = this.scene;
      this.all.set(
        id,
        wanted.map((worn) => ({ worn, figure: new Figure(layers, assets.sprite('px')) })),
      );
    }
  }
  private drop(id: number): void {
    for (const { figure } of this.all.get(id) ?? []) figure.destroy();
    this.all.delete(id);
  }

  /** Whether they have one of the hats of the group on, which is always the last thing of all. */
  hasHat(id: number): boolean {
    return this.all.get(id)?.at(-1)?.worn.at === 'hat';
  }

  /**
   * On that player, who has just been drawn like that with their feet there. `lies`: they are on the ground, on top of it.
   * `load`: the crop on top of what they push, or null.
   */
  draw(
    id: number,
    body: Figure,
    x: number,
    y: number,
    stance: Stance,
    alpha: number,
    lies: boolean,
    load: CropKind | null = null,
  ): void {
    const pieces = this.all.get(id);
    if (!pieces) return;
    const { hat } = this,
      has = body.hatInto(hat);
    const toHat = has ? Math.round(hat.x - x - HAT.x * stance.flip) : 0,
      upHat = has ? Math.round(hat.y - y - HAT.y) : 0;
    let dx = toHat,
      dy = upHat;
    if (Math.abs(dx) > OFF || Math.abs(dy) > OFF) dx = dy = 0;
    for (const { worn, figure } of pieces) {
      if (worn.at === 'hat') {
        // Wherever it is: in their hand, or on the ground beside them.
        if (has) pose(this.scene.assets, figure, worn.clip, x + toHat, y + upHat, stance);
        else figure.hide();
        figure.depth = y - stance.feet + 2 * OVER;
        figure.alpha = alpha;
        continue;
      }
      const isPushed = load !== null && worn.loaded === null;
      if (lies || isPushed || (stance.view === 'back' && (worn.at === 'chest' || worn.covered))) {
        figure.hide();
        continue;
      }
      const loaded = load === null ? undefined : worn.loaded?.[load],
        isBack = stance.view === 'back';
      // What is on the ground does not follow their hat.
      if (loaded) pose(this.scene.assets, figure, loaded, x, y, stance);
      else pose(this.scene.assets, figure, worn.clip, x + dx, y + dy, stance);
      // From behind, their back is what is seen, and what they push is beyond them. Otherwise it is before all but the hat.
      const over = loaded ? (isBack ? UNDER : 1.5 * OVER) : worn.at !== 'back' || isBack ? OVER : UNDER;
      figure.depth = y - stance.feet + over;
      figure.alpha = alpha;
    }
  }

  /** Those of the players who are not seen: nothing that they carried stays in the air. */
  sweep(players: readonly { id: number }[]): void {
    for (const [id, pieces] of this.all) {
      let isSeen = false;
      for (let i = 0; i < players.length; i++) isSeen ||= players[i].id === id;
      if (!isSeen) for (const { figure } of pieces) figure.hide();
    }
  }
}
