import { Container, type Sprite } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { Crop, Ev, EnemyKind, PLOTS, Phase, type PlotView } from '@ce/shared';
import type { ClipName } from '../src/art/atlas.ts';
import { lengthOf } from '../src/art/timeline.ts';
import type { Act } from '../src/entities/card.ts';
import { cardOf } from '../src/entities/events.ts';
import { JUST_IN_TIME, SAVED, WAKING } from '../src/entities/waking.ts';
import { Fx } from '../src/render/fx.ts';
import { shadeBodies, type Lights } from '../src/render/lights.ts';
import type { Shade } from '../src/render/shade.ts';
import type { Scene } from '../src/render/layers.ts';
import { clips, empty, restless, run, watch, type Around } from './waking-scene.ts';

describe('la escena de cada planta', () => {
  it('no tapa ningún aro, aunque llegue después', () => {
    const { layers, farm } = watch();
    expect(layers.marks.children).toEqual([farm['marker']]);
    const over = layers.world.children;
    expect(layers.cracks.children).not.toEqual([]);
    expect(over.indexOf(layers.cracks)).toBeLessThan(over.indexOf(layers.marks));
  });

  it('con dos que despiertan a la vez, la que manda no cambia', () => {
    const on = watch();
    const leads: number[] = [];
    // What the news say is rounded, each one in its own way: now one is ahead, now the other.
    for (let left = 180; left > 0; left--) {
      const wrong = left % 3 === 0 ? 0.9 : -0.9;
      on.draw((180 - left) / 30, [restless(left), restless(left + wrong, Crop.Pumpkin)]);
      leads.push(on.waking.first);
    }
    expect(new Set(leads).size).toBe(1);
  });

  it('otra que despierta claramente antes sí manda, y la siguiente cuando esa ya no está', () => {
    const on = watch();
    const first = (plots: PlotView[]): number => {
      on.draw(0, plots);
      return on.waking.first;
    };
    expect(first([restless(90)])).toBe(0);
    expect(first([restless(90), restless(82)])).toBe(0);
    expect(first([restless(90), restless(75)])).toBe(1);
    expect(first([restless(90), empty])).toBe(0);
    expect(first([empty, empty])).toBe(-1);
    expect(first([empty, empty, restless(90)])).toBe(2);
    // This game has fewer plots than the one before.
    expect(first([restless(90)])).toBe(0);
  });

  it.each([Phase.Won, Phase.Lost, Phase.Lobby])('al acabar la partida no queda nada de ella (fase %i)', (phase) => {
    const on = watch();
    const plots = [restless(50), restless(40, Crop.Chili), restless(170)];
    run(on, 4, 4.6, () => plots);
    // Right after a beat, whose wave is still on its way.
    on.draw(4.6, [restless(50), restless(43, Crop.Chili)]);
    on.draw(4.65, plots);
    expect(on.seen(WAKING.wave)).not.toEqual([]);
    expect(on.seen(WAKING.tip)).not.toEqual([]);
    // The news keep saying that they are restless: nobody touches them any more.
    for (let s = 4.6; s < 5.3; s += 1 / 30) on.draw(s, plots, { phase });
    const { cracks, wave, root, tip, dial, arrow } = WAKING;
    for (const name of [cracks, wave, root, tip, dial, arrow]) expect(on.seen(name)).toEqual([]);
    expect(on.lights).toEqual([]);
  });

  it('las raíces van por debajo de los aros que avisan de un golpe, y la noche las oscurece como a los cuerpos', () => {
    const on = watch();
    run(on, 0, 3, (left) => [restless(left)]);
    const { roots, bodies } = on.layers;
    const drawn = roots.children.filter(({ visible }) => visible).length;
    expect(drawn).toBeGreaterThan(5);
    const own = new Set(clips.get(WAKING.root)!.layers.body!.map((frame) => frame?.texture));
    expect((bodies.children as Sprite[]).some(({ visible, texture }) => visible && own.has(texture))).toBe(false);
    const night = { dark: 1, tint: () => 0x123456 } as unknown as Shade;
    shadeBodies(night, on.layers);
    expect(new Set((roots.children as Sprite[]).filter((s) => s.visible).map(({ tint }) => tint))).toEqual(
      new Set([0x123456]),
    );
  });

  it('su flor deja ver a quien tenga detrás: quien juega, un compañero, uno caído o un enemigo', () => {
    const { x, y } = PLOTS[0];
    /** How much of the dial is seen after a while with that around. */
    const alpha = (around: Around): number => {
      const on = watch();
      for (let s = 0; s < 1; s += 1 / 30) on.draw(s, [restless(100)], around);
      return on.layers.signs.children.find(({ visible }) => visible)!.alpha;
    };
    const behind = { x: x + 6, y: y - 32 };
    expect(alpha({})).toBe(1);
    expect(alpha({ me: behind })).toBeLessThan(0.5);
    expect(alpha({ players: [{ id: 1, ...behind }] })).toBeLessThan(0.5);
    expect(alpha({ players: [{ id: 1, downed: true, ...behind }] })).toBeLessThan(0.5);
    expect(alpha({ enemies: [{ kind: EnemyKind.Tick, ...behind }] })).toBeLessThan(0.5);
    // In front of the plant nobody is under it.
    expect(alpha({ me: { x, y: y + 10 } })).toBe(1);
  });

  it('se aclara poco a poco, y al aparecer ya lo está', () => {
    const on = watch();
    const me = { x: PLOTS[0].x, y: PLOTS[0].y - 32 };
    const alpha = (): number => on.layers.signs.children.find(({ visible }) => visible)!.alpha;
    on.draw(0, [restless(100)]);
    on.draw(1 / 30, [restless(99)], { me });
    expect(alpha()).toBeGreaterThan(0.5);
    expect(alpha()).toBeLessThan(1);
    on.draw(2 / 30, [empty]);
    on.draw(3 / 30, [restless(98)], { me });
    expect(alpha()).toBeLessThan(0.5);
  });
});

describe('al despertar', () => {
  it('la cámara tiembla 3 como mucho', () => {
    const joltOf = ({ show }: Act): number => {
      const jolts = [0];
      const fx = { jolt: (n: number) => void jolts.push(n), sudden() {}, add() {} };
      show!(fx as unknown as Fx, 0, 0, 0);
      return Math.max(...jolts);
    };
    const wakes = cardOf({ type: Ev.Awaken, x: 0, y: 0, a: Crop.Corn, target: 0 });
    expect(joltOf(wakes)).toBe(3);
    expect(joltOf(JUST_IN_TIME)).toBeLessThanOrEqual(3);
  });

  it('el destello y el anillo son aparte, y con menos movimiento no se ven', () => {
    const lit: number[] = [];
    const lights = { flash: (x: number) => void lit.push(x) } as unknown as Lights;
    const fx = new Fx({} as Scene['assets'], new Container(), lights);
    const acts = [
      SAVED,
      JUST_IN_TIME,
      ...Object.values(Crop).map((a) => cardOf({ type: Ev.Awaken, x: 0, y: 0, a, target: 0 })),
    ];
    for (const { show, ring, clip } of acts) {
      show!(fx, 1, 0, 0);
      // It goes with the rest of it, and there is nothing else in it.
      expect(Object.keys(clips.get(ring!)!.layers)).toEqual(['ground']);
      expect(lengthOf(clips.get(ring!)!.timeline)).toBeLessThan(lengthOf(clips.get(clip as ClipName)!.timeline));
    }
    expect(lit).toHaveLength(acts.length);
    fx.calm = true;
    for (const { show } of acts) show!(fx, 1, 0, 0);
    expect(lit).toHaveLength(acts.length);
  });
});
