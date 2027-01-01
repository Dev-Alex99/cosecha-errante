import { BUILDINGS, Building, GUESTS, Guest, type GuestId, type RunState } from '@ce/shared';
import { RAMPS } from '../art/palette.ts';
import { BUILDING_AT, LODGERS, SILL } from '../entities/inn.ts';
import { CARRIED, type Worn } from '../entities/worn.ts';
import { createStance, play, pose, seen, type Clip } from './clips.ts';
import { Figure } from './figure.ts';
import type { Scene } from './layers.ts';

/** Who stands there, from the front. */
const SOMEBODY: Clip = seen('player.rest');
/** Of none of those who travel. */
const PLAIN = Number.parseInt(RAMPS.linen[2].slice(1), 16);
const OVER = 0.01;
const ASLEEP = play('cat.asleep'),
  SITS = play('cat.sits');

/** One who stays at the inn, with what they carry. */
class Lodger {
  private readonly body: Figure;
  private readonly things: readonly { worn: Worn; figure: Figure }[];
  constructor(scene: Scene, guest: GuestId) {
    const make = (): Figure => new Figure(scene.layers, scene.assets.sprite('px'));
    this.body = make();
    this.things = CARRIED[guest].map((worn) => ({ worn, figure: make() }));
  }
  draw(scene: Scene, x: number, y: number, stance: ReturnType<typeof createStance>): void {
    pose(scene.assets, this.body, SOMEBODY, x, y, stance);
    this.body.depth = y;
    for (const { worn, figure } of this.things) {
      pose(scene.assets, figure, worn.clip, x, y, stance);
      figure.depth = y + (worn.at === 'back' ? -OVER : OVER);
    }
  }
  hide(): void {
    this.body.hide();
    for (const { figure } of this.things) figure.hide();
  }
}

/** By the door of the inn, each guest whom nobody travels as. And upstairs, its cat. */
export class Lodgers {
  private readonly all = new Map<GuestId, Lodger>();
  private readonly cat: Figure;
  private readonly stance = createStance();
  private readonly scene: Scene;
  private readonly players: () => RunState['players'];

  constructor(scene: Scene, players: () => RunState['players']) {
    this.scene = scene;
    this.players = players;
    this.cat = new Figure(scene.layers, scene.assets.sprite('px'));
    for (const guest of Object.values(Guest)) if (guest !== Guest.Usual) this.all.set(guest, new Lodger(scene, guest));
    Object.assign(this.stance, { view: 'front', color: PLAIN, mark: null, outline: 0 });
  }

  /** `level`: that of the inn, as it is seen. `isDark`: its lamp is lit. */
  draw(level: number, ahead: number, isDark: boolean): void {
    const { scene, stance } = this,
      players = this.players();
    stance.time = scene.time;
    for (const [guest, one] of this.all) {
      let isAway = level < GUESTS[guest].level;
      for (let i = 0; i < players.length; i++) isAway ||= players[i].guest === guest;
      const at = LODGERS[guest];
      if (isAway || !at) one.hide();
      else {
        stance.id = guest;
        one.draw(scene, BUILDING_AT.x + at.x + ahead, BUILDING_AT.y + at.y, stance);
      }
    }
    if (level < BUILDINGS[Building.Inn].levels.length) return this.cat.hide();
    stance.id = 0;
    pose(
      scene.assets,
      this.cat,
      isDark ? SITS : ASLEEP,
      BUILDING_AT.x + SILL.x + ahead,
      BUILDING_AT.y - SILL.up,
      stance,
    );
    this.cat.depth = BUILDING_AT.y + OVER;
  }
  hide(): void {
    for (const one of this.all.values()) one.hide();
    this.cat.hide();
  }
}
