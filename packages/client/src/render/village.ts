import type { Container, Sprite } from 'pixi.js';
import { BUILDINGS, asked, isCrop, worksOf, type BuildingId, type Village as Rebuilt } from '@ce/shared';
import type { ClipName } from '../art/atlas.ts';
import { BUILDING_CARDS, FOUNTAIN_CARD, LAND, WANTS, WAY_SIGN } from '../entities/buildings.ts';
import { createStance, pose, type Clip } from './clips.ts';
import { Figure } from './figure.ts';
import type { Rect } from './framing.ts';
import { addSprite, crisp, show, type Scene } from './layers.ts';
import { signPlace } from './signs.ts';

/** Further than this from where it stops, nothing of it is on any screen. */
const SEEN = 900;

interface Standing {
  figure: Figure;
  x: number;
  y: number;
  clip: (village: Rebuilt) => Clip | null;
}

/** What the next level of a building asks for, over it. */
class Wants {
  private readonly id: BuildingId;
  private readonly over: Figure;
  private readonly boards: { board: Sprite; count: Sprite }[] = [];
  private readonly scene: Scene;

  /** `over`: the building, already drawn in this frame. */
  constructor(scene: Scene, id: BuildingId, over: Figure) {
    this.scene = scene;
    this.id = id;
    this.over = over;
  }

  draw(village: Rebuilt | null, x: number, y: number): void {
    const { id } = this;
    for (const { board, count } of this.boards) board.visible = count.visible = false;
    const next = village && BUILDINGS[id].levels[worksOf(village, id).level];
    if (!village || !next) return;
    let all = 1;
    for (const key in next.needs) all += Number(isCrop(Number(key)));
    // Its drawing starts at its roof.
    const { body } = this.over;
    const top = Math.round(y - body.anchor.y * body.height - WANTS.up);
    let at = Math.round(x - ((all - 1) * WANTS.apart) / 2),
      i = 0;
    for (const key in next.needs) {
      const crop = Number(key);
      const board = isCrop(crop) && WANTS.crops[crop];
      if (!board) continue;
      const { needs, has } = asked(village, id, crop);
      this.put(i++, board, needs - has, at, top);
      at += WANTS.apart;
    }
    this.put(i, WANTS.relic, Number(!worksOf(village, id).relic), at, top);
  }

  private put(i: number, clip: ClipName, missing: number, x: number, y: number): void {
    const { assets, layers } = this.scene;
    const make = (): Sprite => crisp(addSprite(layers.signs, assets.sprite('px')));
    const { board, count } = (this.boards[i] ??= { board: make(), count: make() });
    show(board, assets.clip(clip).layers.body?.[0]);
    const figures = assets.clip(WANTS.count).layers.body;
    show(count, figures?.[missing > 0 ? Math.min(missing, 9) : figures.length - 1]);
    board.position.set(x, y);
    count.position.set(x, y);
  }
}

/** The village where the beast rests. It comes with the land, and it is as the group has left it. */
export class Village {
  private readonly land: Figure;
  private readonly all: Standing[];
  private readonly wants: { of: Wants; x: number; y: number }[] = [];
  private readonly stance = createStance();
  private readonly scene: Scene;
  /** Where it is, on the edge of the screen, while it can be reached and is not seen. */
  private readonly sign: Figure;
  private readonly place = { x: 0, y: 0, arrow: 0 };
  private isBeside = false;

  /** In `land`: over the land, and under the beast. */
  constructor(scene: Scene, land: Container) {
    this.scene = scene;
    const { assets, layers } = scene;
    const nothing = assets.sprite('px');
    this.land = new Figure(layers, nothing, land);
    this.sign = new Figure(layers, nothing, layers.signs);
    this.all = [{ figure: new Figure(layers, nothing), ...FOUNTAIN_CARD.at, clip: () => FOUNTAIN_CARD.clip }];
    for (const [key, { at, stages, sign }] of Object.entries(BUILDING_CARDS)) {
      const id = Number(key) as BuildingId;
      const levelOf = (village: Rebuilt): number => worksOf(village, id).level;
      const figure = new Figure(layers, nothing);
      this.wants.push({ of: new Wants(scene, id, figure), ...at });
      this.all.push(
        {
          figure,
          ...at,
          clip: (village) => stages[Math.min(levelOf(village), stages.length - 1)],
        },
        {
          figure: new Figure(layers, nothing),
          ...sign.at,
          clip: (village) => (levelOf(village) === 0 ? sign.clip : null),
        },
      );
    }
  }

  /** `ahead`: units of land until the beast is beside it. Null if it is not on its way there. */
  draw(village: Rebuilt | null, ahead: number): void {
    const { assets, time } = this.scene,
      { stance } = this;
    this.isBeside = village !== null && Math.abs(ahead) < 1;
    if (!village || ahead > SEEN) {
      this.land.hide();
      for (const { figure } of this.all) figure.hide();
      for (const { of } of this.wants) of.draw(null, 0, 0);
      return;
    }
    stance.time = time;
    pose(assets, this.land, LAND.clip, LAND.at.x + ahead, LAND.at.y, stance);
    for (const { figure, x, y, clip } of this.all) {
      const now = clip(village);
      if (!now) {
        figure.hide();
        continue;
      }
      pose(assets, figure, now, x + ahead, y, stance);
      figure.depth = y;
    }
    for (const { of, x, y } of this.wants) of.draw(village, x + ahead, y);
  }

  /** Once the camera is in its place. `window`: what the screen shows. */
  point(window: Rect): void {
    const { scene, place, stance } = this,
      { clip, at, swings } = WAY_SIGN;
    if (!this.isBeside || at.x < window.left + window.width) {
      this.sign.hide();
      return;
    }
    signPlace(window, at.x, at.y, place);
    const art = scene.assets.clip(clip.clip),
      swing = scene.calm ? 0 : Math.round(Math.sin(scene.time * 5) * swings);
    // From above it is down there: the eight arrows go clockwise.
    const frame = place.arrow === 7 ? 0 : place.arrow === 1 ? 2 : 1;
    this.sign.draw(art, frame, Math.round(place.x) - swings + swing, Math.round(place.y), stance);
  }
}
