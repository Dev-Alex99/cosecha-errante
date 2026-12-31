import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BEAST,
  DAY_TICKS,
  DT,
  Leg,
  NIGHT_TICKS,
  STOP,
  TICK_RATE,
  World,
  decodeSnapshot,
  encodeSnapshot,
  runState,
} from '@ce/shared';
import { BEAST_EYE, LIES } from '../src/entities/beast.ts';
import { Beast } from '../src/render/beast.ts';
import type { FrameData } from '../src/render/moment.ts';
import type { Village } from '../src/render/village.ts';
import { FRAME, walking } from './walk.ts';

vi.mock('../src/sound/audio.ts', () => ({ play() {}, silence() {} }));

/** The beast beside the village, and what is seen of it. */
function resting() {
  const { scene, scenery } = walking();
  const clips = new Set<string>();
  const assets = { ...scene.assets };
  scene.assets.clip = (name) => {
    clips.add(name);
    return assets.clip(name);
  };
  let eyes = 0;
  scene.lights.add = (_x, _y, light) => {
    if (light === BEAST_EYE) eyes++;
  };
  const beast = new Beast(scene, scenery);
  /** What the village is told: what there is, whether the beast lies there, and whether they say goodbye. */
  let told: [there: boolean, lies: boolean, leaves: boolean] = [false, false, false];
  const draw: Village['draw'] = (_dt, village, _ahead, lies, ends) => void (told = [village !== null, lies, ends]);
  beast.village = { draw } as Village;
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  const look = (anew = false): void => {
    scene.time += DT;
    clips.clear();
    eyes = 0;
    const now = decodeSnapshot(encodeSnapshot(w));
    beast.draw(DT, { a: now, b: now, t: 1, anew, ghosts: [], ...runState(w, 0) } as unknown as FrameData, FRAME);
  };
  const live = (seconds: number): void => {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      Object.assign(w, { food: 60, beastHp: BEAST.hp, enemies: [] });
      w.step();
      look();
    }
  };
  const leg = scene.layers.land.children.filter((s) => 'texture' in s && s.texture === scene.assets.leg)[2];
  const shade = scene.layers.land.children.find((s) => 'alpha' in s && s.alpha === 0.4)!;
  Object.assign(w, { leg: Leg.LastNight, distance: BEAST.journey, night: true, clock: NIGHT_TICKS - 1 });
  look(true);
  return {
    w,
    beast,
    live,
    look,
    foot: () => [Math.abs(leg.x), leg.y] as const,
    shade: () => shade.y,
    clips,
    get told() {
      return told;
    },
    get eyes() {
      return eyes;
    },
  };
}

describe('la bestia, junto al pueblo', () => {
  let r: ReturnType<typeof resting>;
  beforeEach(() => {
    r = resting();
  });

  it('se tumba al llegar, con las patas dentro, y duerme; de pie no', () => {
    r.live(STOP.arrives / TICK_RATE - 0.5);
    expect(r.w.leg).toBe(Leg.Descent);
    expect(r.clips).not.toContain('beast.doze');
    expect(r.eyes).toBe(1);
    expect(r.told).toEqual([true, false, false]);
    const [, walks] = r.foot(),
      far = r.shade();
    r.live(0.6 + LIES.seconds * 3);
    expect(r.w.leg).toBe(Leg.Village);
    const lying = r.foot();
    // A foot that walks is never more than 5 over the ground.
    expect(lying[1]).toBeLessThan(walks - 5);
    expect(r.shade()).toBe(far - LIES.shade);
    expect(r.told).toEqual([true, true, false]);
    expect(r.clips).toContain('beast.doze');
    // With its eye shut it gives no light.
    expect(r.eyes).toBe(0);
    r.live(3);
    expect(r.foot()).toEqual(lying);
  });

  it('se levanta antes de irse, y sigue de pie', () => {
    r.live(STOP.arrives / TICK_RATE + LIES.seconds * 3);
    const [x, y] = r.foot();
    r.w.clock = DAY_TICKS - Math.round(LIES.up * TICK_RATE);
    r.live(LIES.seconds + 0.3);
    expect(r.w.leg).toBe(Leg.Village);
    const [standingX, standingY] = r.foot();
    expect(r.told).toEqual([true, false, true]);
    expect(standingX).toBeGreaterThan(x);
    expect(standingY).toBeGreaterThan(y + LIES.feet.y / 3);
    expect(r.clips).not.toContain('beast.doze');
    expect(r.eyes).toBe(1);
  });

  it('quien entra entonces la encuentra ya tumbada', () => {
    r.live(STOP.arrives / TICK_RATE + LIES.seconds * 3);
    const lying = r.foot();
    r.look(true);
    expect(r.foot()).toEqual(lying);
  });

  it('la tarde pasa de 0 a 1, y en el camino no la hay', () => {
    expect(r.beast.evening).toBe(0);
    r.live(STOP.arrives / TICK_RATE + 1);
    const early = r.beast.evening;
    expect(early).toBeGreaterThan(0);
    expect(early).toBeLessThan(0.5);
    r.w.clock = DAY_TICKS - 5;
    r.live(0.1);
    expect(r.beast.evening).toBeGreaterThan(0.95);
    r.live(1);
    expect(r.w.leg).toBe(Leg.Road);
    expect(r.told).toEqual([false, false, false]);
    expect(r.beast.evening).toBe(0);
  });
});
