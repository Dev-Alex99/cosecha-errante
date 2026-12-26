import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Btn, CORN_SHOT, Crop, Ev, GameHost, encodeInput, decodeInput, type GameEvent } from '@ce/shared';
import { Game } from '../src/game.ts';
import type { Hud } from '../src/hud.ts';
import type { Controls } from '../src/input.ts';
import type { Link } from '../src/net.ts';
import type { FrameData, View } from '../src/view.ts';

/** The real Game with a real host, and a view that only remembers what it was asked to draw. */
function table() {
  const host = new GameHost(2, () => 7);
  host.join();
  host.join();
  host.start();
  const drawn: (FrameData | null)[] = [];
  const effects: GameEvent[] = [];
  const link: Link = {
    onMessage() {},
    onSnapshot() {},
    onStatus() {},
    send() {},
    update() {},
    leave: () => Promise.resolve(),
    sendInput() {},
  };
  const view = {
    screenToWorld: () => ({ x: 50, y: 0 }),
    render: (_dt: number, f: FrameData | null) => void drawn.push(f),
    effect: (e: GameEvent) => void effects.push(e),
    hurtShake() {},
  };
  const controls = {
    crop: 0,
    mouseX: 0,
    mouseY: 0,
    buttons: 0,
    sample: () => ({ mx: 0, my: 0, buttons: controls.buttons }),
  };
  const game = new Game(
    link,
    view as unknown as View,
    { update() {}, banner() {} } as unknown as Hud,
    controls as unknown as Controls,
  );
  const deliver = (steps: number): void => {
    for (let i = 0; i < steps; i++) {
      const data = host.step()?.get(0);
      if (data) link.onSnapshot(data);
      game.frame(1 / 30);
    }
  };
  /** The other player shoots: something to see and hear a moment later. */
  const shoot = (): void => {
    host.input(1, decodeInput(encodeInput({ seq: 1, mx: 0, my: 0, ax: 99, ay: 0, buttons: Btn.Fire, crop: 0 }))!);
  };
  return { host, game, controls, drawn, effects, deliver, shoot };
}

beforeEach(() => vi.stubGlobal('document', { hidden: false }));

describe('al volver a la partida', () => {
  it('sigue a la vista lo último que se vio, nunca el menú, y nada se mezcla con lo nuevo', () => {
    const { host, game, drawn, effects, deliver, shoot } = table();
    game.welcome(0, 2);
    deliver(20);
    shoot();
    deliver(2);
    const before = host.world.tick;
    // Time goes on without this player.
    for (let i = 0; i < 300; i++) host.step();
    drawn.length = 0;
    game.welcome(0, 2);
    game.frame(1 / 60);
    // A little behind, as always, to have two snapshots to draw between.
    expect(before - drawn[0]!.b.tick).toBeLessThanOrEqual(4);

    deliver(2);
    drawn.length = 0;
    deliver(2);
    for (let i = 0; i < 20; i++) game.frame(1 / 60);
    expect(drawn.every((f) => f && f.a.tick > before)).toBe(true);
    expect(effects.filter((e) => e.type === Ev.Shoot)).toEqual([]);
  });

  it('con la partida parada llega el mismo instante muchas veces, y se sigue dibujando en su sitio', () => {
    const { host, game, drawn, deliver } = table();
    game.welcome(0, 2);
    deliver(20);
    drawn.length = 0;
    for (const id of [0, 1]) host.setAbsent(id, true);
    deliver(40);
    for (let i = 0; i < 20; i++) game.frame(1 / 60);
    expect(drawn.every((f) => f && Number.isFinite(f.t) && f.a.tick >= f.b.tick - 2)).toBe(true);
  });
});

describe('los disparos propios', () => {
  it.each([
    ['maíz', Crop.Corn, CORN_SHOT.pellets],
    ['calabaza', Crop.Pumpkin, 0],
  ])('al usar %s se ven al instante los que no dependen del servidor', (_, crop, shown) => {
    const { game, controls, drawn, deliver } = table();
    game.welcome(0, 2);
    deliver(4);
    Object.assign(controls, { crop, buttons: Btn.Use });
    game.frame(1 / 30);
    controls.buttons = 0;
    const frames = drawn.length;
    expect(drawn.at(-1)!.ghosts).toHaveLength(shown);
    for (let i = 0; i < CORN_SHOT.life; i++) game.frame(1 / 30);
    expect(drawn.length).toBeGreaterThan(frames);
    expect(drawn.at(-1)!.ghosts).toHaveLength(0);
  });
});
