import {
  ENEMIES,
  Shot,
  TEARS,
  TICK_RATE,
  Weeps,
  isInTears,
  layersLeft,
  layersOf,
  type EnemyKind,
  type EnemyView,
  type Snapshot,
} from '@ce/shared';
import { frameAt } from '../art/timeline.ts';
import type { Change } from '../changes.ts';
import { once } from '../once.ts';
import type { Act } from '../entities/card.ts';
import { ENEMY_CARDS } from '../entities/index.ts';
import type { Actor } from './actors.ts';
import type { Stance } from './clips.ts';
import type { Enemies } from './enemies.ts';
import { Figure } from './figure.ts';
import type { Scene } from './layers.ts';
import type { FrameData } from './moment.ts';

// What onions do to whoever is hit: they cry, and one of them comes apart in layers. It arrives with the part of the code
// of the onion, and nobody else pays for it.

/** On whoever is in the tears, over whatever they do, and on a boss that still has many. */
export const WEEPING = 'tears.eyes';
export const FLOODED = 'tears.flood';
/** A boss throws off the last ones. Its body also shakes. */
export const shrugs: Act = {
  show: (fx) => fx.jolt(1),
  clip: 'tears.shaken',
  sound: 'onionShake',
};
/** Seconds that it shakes its head, and how far to each side. */
const SHAKES = { seconds: 0.6, far: 3 };
/** How far over its place the drawing of the tears has the eyes. */
const EYES = 13;
/** What onions have left on the ground: most of the time nothing, and then nobody is looked at. */
const puddlesOf = once((shots: Snapshot['shots']) => [...shots.values()].filter(({ kind }) => kind === Shot.Tears));
const cries = (weeps: Weeps): boolean => weeps === Weeps.Yes || weeps === Weeps.Less;

export class Weeping {
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  /** How much it cries where it has just been put. */
  look({ b }: FrameData, e: EnemyView, s: Actor): void {
    const weeps = this.weepsOf(b, e, s);
    if (weeps === Weeps.Dry && cries(s.weeps)) s.shookAt = this.scene.time;
    s.weeps = weeps;
  }

  /** With its eyes shut each blow does more: the tears jump, and the number is larger. */
  struck({ weeps, x, y }: Actor): void {
    if (cries(weeps)) this.scene.fx.puff(x, y - 12, 0xcfeaf2, 7, 62, 150);
  }

  /** How far to one side its head is. */
  shaking({ shookAt }: Actor): number {
    const since = this.scene.time - shookAt;
    return since < SHAKES.seconds ? Math.round(Math.sin(since * 40) * SHAKES.far * (1 - since / SHAKES.seconds)) : 0;
  }

  /**
   * With its eyes full of tears it drags its feet: how many seconds behind the rest its steps are. It keeps them when it
   * stops, or it would jump to another moment of its walk.
   */
  lagOf(s: Actor): number {
    const { time } = this.scene;
    if (cries(s.weeps)) s.lag += (time - s.pacedAt) * (1 - TEARS.pace);
    s.pacedAt = time;
    return s.lag;
  }

  draw(s: Actor, stance: Stance): void {
    const { assets, layers, time } = this.scene;
    if (!cries(s.weeps)) return s.tears?.hide();
    s.tears ??= new Figure(layers, assets.sprite('px'));
    const { eyes } = ENEMY_CARDS[s.kind as EnemyKind];
    const art = assets.clip(eyes && s.weeps === Weeps.Yes ? FLOODED : WEEPING);
    const x = s.x + s.flip * (eyes?.ahead ?? 0),
      y = s.y + stance.feet - (eyes ? eyes.up - EYES : 0);
    s.tears.draw(art, frameAt(art.timeline, time * TICK_RATE + s.id), x, y, stance);
    s.tears.depth = s.y + 0.02;
  }

  /** A boss says it. The rest cry if they are where the tears are, and nests have no eyes. */
  private weepsOf(b: Snapshot, { kind, weeps }: EnemyView, at: Actor): Weeps {
    const { family } = ENEMIES[kind];
    if (family === 'boss') return weeps;
    if (family === 'nest') return Weeps.No;
    const puddles = puddlesOf(b.shots);
    for (let i = 0; i < puddles.length; i++) if (isInTears(puddles[i], at)) return Weeps.Yes;
    return Weeps.No;
  }

  /**
   * What no event tells: who has lost a layer since then, however many, and which boss has cried all it could. `enemies`
   * knows where each one looks.
   */
  between(a: Snapshot, b: Snapshot, enemies: Pick<Enemies, 'last'>): Change[] {
    const all: Change[] = [];
    for (const { id, kind, x, y, hp, weeps } of b.enemies.values()) {
      const before = a.enemies.get(id);
      if (!before) continue;
      const def = ENEMIES[kind],
        { peels, eyes, feet = 0 } = ENEMY_CARDS[kind];
      // One of them flies. That of its death is in the card of its end.
      const had = peels ? layersLeft(def, before.hp) : 0;
      if (peels && layersLeft(def, hp) < had) all.push({ act: peels[had === layersOf(def) ? 0 : 1], x, y, a: kind });
      if (eyes && weeps === Weeps.Dry && before.weeps !== Weeps.Dry)
        all.push({ act: shrugs, x: x + eyes.ahead * enemies.last(kind, x, y).flip, y: y + feet - eyes.up, a: kind });
    }
    return all;
  }
}
