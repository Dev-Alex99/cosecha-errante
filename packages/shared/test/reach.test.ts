import { describe, expect, it } from 'vitest';
import {
  Biome,
  Btn,
  CROPS,
  Crop,
  EMBER,
  ENEMIES,
  EnemyKind,
  Ev,
  Stage,
  TEARS,
  sec,
  storeOf,
  type CropKind,
  type Enemy,
  type Player,
  type PlayerInput,
  type World,
} from '../src/index.ts';
import { Beginners, botInput } from './bot.ts';
import { distance } from './ground.ts';
import { live, waiting } from './queen-scene.ts';
import { reaches, standFor } from './reach.ts';
import { ADAPTIVE, STRATEGIES, type Policy } from './strategies.ts';
import { Team } from './team.ts';

const BOSSES = [EnemyKind.NestQueen, EnemyKind.EmberColossus, EnemyKind.WhiteHunger] as const;
const LANDS = {
  [EnemyKind.NestQueen]: Biome.Forest,
  [EnemyKind.EmberColossus]: Biome.Volcano,
  [EnemyKind.WhiteHunger]: Biome.Ice,
};

/** One of them alone with a boss, which has just come and does nothing else, and a plot for whoever looks for work. */
function facing(kind: (typeof BOSSES)[number], stock: number[]): { w: World; boss: Enemy; p: Player } {
  const w = waiting();
  w.biome = LANDS[kind];
  live(w);
  const boss = w.enemies.find((e) => e.kind === kind)!;
  Object.assign(w, { enemies: [boss], stock });
  w['wave'].budget = 0;
  return { w, boss, p: w.players.get(0)! };
}
/** A tick in which the boss only walks, without moving from there. */
function still(w: World, boss: Enemy, at = { x: 0, y: -40 }): void {
  Object.assign(boss, { ...at, state: 'walk', age: 0, cooldown: sec(30) });
  live(w);
}

describe('lo que los bots creen que alcanza cada disparo es lo que alcanza', () => {
  const shots = [Crop.Chili, Crop.Pumpkin, Crop.Onion] as const;
  /** Whether it notices a shot from that far. */
  function notices(kind: (typeof BOSSES)[number], crop: CropKind, d: number): boolean {
    const { w, boss, p } = facing(kind, storeOf(2, 2, 2, 2));
    still(w, boss);
    Object.assign(p.mover, { x: boss.x - d, y: boss.y });
    const aim = { mx: 0, my: 0, ax: boss.x, ay: boss.y, crop };
    const isHit = (): boolean => w.events.some(({ type }) => type === Ev.Hit || type === Ev.Dull);
    w.events.length = 0;
    // The flame is there at once. The rest takes a while to fall.
    w.applyInput(0, { seq: 1, ...aim, buttons: Btn.Use });
    for (let i = 0; i < TEARS.flight + 4 && !isHit(); i++) still(w, boss);
    return isHit();
  }
  /** The farthest whole step at which they believe that it gets there. */
  function farthest(kind: (typeof BOSSES)[number], crop: CropKind): number {
    let most = 0;
    for (let d = 60; d < 260; d++) if (reaches(crop, { kind }, d)) most = d;
    return most;
  }

  it.each(BOSSES.flatMap((kind) => shots.map((crop) => [ENEMIES[kind].name, CROPS[crop].weapon, kind, crop] as const)))(
    '%s, con %s',
    (_, __, kind, crop) => {
      const most = farthest(kind, crop);
      expect(notices(kind, crop, most - 1)).toBe(true);
      expect(standFor(crop, { kind })).toBeLessThan(most);
    },
  );
  // What falls goes on around where it does.
  it.each(BOSSES)('y la llama, ni un paso más (jefe %i)', (kind) => {
    expect(notices(kind, Crop.Chili, farthest(kind, Crop.Chili) + 2)).toBe(false);
  });
});

describe('con chile en el almacén, la costra fría del Rescoldo no espera', () => {
  type Input = (w: World, p: Player, seq: number) => PlayerInput;
  const plan = (policy: Partial<Policy>): Input => {
    const team = new Team({ ...ADAPTIVE, ...policy }, 1);
    return (w, p, seq) => team.input(w, p, seq);
  };
  const beginners = new Beginners(() => 0.5);
  it.each<[string, Input]>([
    ['adaptativa', plan({})],
    ['sinTaller', plan(STRATEGIES.sinTaller)],
    ['medio', (w, p, seq) => botInput(w, p, seq, 22)],
    ['aLoMismo', (w, p, seq) => beginners.input(w, p, seq)],
  ])('%s se acerca desde lejos y se la pone al rojo', (_, input) => {
    const { w, boss, p } = facing(EnemyKind.EmberColossus, storeOf(0, 3, 0));
    for (const plot of w.plots) Object.assign(plot, { stage: Stage.Growing, t: 0 });
    Object.assign(p.mover, { x: 0, y: 190 });
    for (let seq = 1; seq <= sec(8) && boss.state !== 'glow'; seq++) {
      still(w, boss);
      w.applyInput(0, input(w, p, seq));
    }
    expect(boss.state).toBe('glow');
    // Without getting any closer than it has to.
    expect(distance(p.mover, boss)).toBeGreaterThan(EMBER.slam + 8);
  });
});
