import { Crop, DECOY, EnemyKind, Shot, World, type Enemy, type Projectile } from '../src/index.ts';

// A world in which somebody carries turnips, for the tests about them.

export function playing(): World {
  const w = new World(7);
  w.addPlayer(0);
  w.setSeeds([Crop.Corn, Crop.Chili, Crop.Turnip]);
  w.start();
  Object.assign(w, { enemies: [], beastHp: 200, food: 90 });
  Object.assign(w.players.get(0)!.mover, { x: -260, y: 0 });
  return w;
}
export const run = (w: World, ticks: number, each: () => void = () => {}): void => {
  for (let i = 0; i < ticks; i++) {
    w.step();
    each();
  }
};
export const born = (w: World, kind: EnemyKind, x: number, y = 0): Enemy =>
  Object.assign(w.spawnEnemy(kind, x, y, true)!, { cooldown: 0 });
export function stick(w: World, x: number, y = 0): Projectile {
  w.launch({ kind: Shot.Decoy, owner: 0, x, y, vx: 0, vy: 0, life: DECOY.lasts, damage: 0, hits: 1 });
  return w.projectiles.at(-1)!;
}
export const decoys = (w: World): number => w.projectiles.filter(({ kind }) => kind === Shot.Decoy).length;
