import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Biome, Phase, TICK_RATE, runState } from '@ce/shared';
import { Beast } from '../src/render/beast.ts';
import type { FrameData } from '../src/render/moment.ts';
import { table } from './table.ts';
import { FRAME, walking } from './walk.ts';

beforeEach(() => vi.stubGlobal('document', { hidden: false }));

/** Ms that a snapshot takes to arrive, and how often one is lost and holds back those behind it, and for how long. */
const NET = { ms: 120, jitter: 60, stall: { every: 3700, ms: 420 } };

/** A game in a room, seen on a screen of so many frames per second through a bad network. */
function room(hz: number) {
  const t = table();
  const { scene, scenery } = walking();
  const beast = new Beast(scene, scenery);
  const world = () => t.host.world;
  const inbox: { due: number; deliver: () => void }[] = [];
  let now = 0,
    ticks = 0,
    sent = 0,
    due = 0,
    run = '';
  t.view.render = (dt, f) => {
    t.drawn[0] = f && { ...f };
    beast.draw(dt, f, FRAME);
  };
  const serve = (): void => {
    // It walks, and nobody stops it.
    Object.assign(world(), { food: 60, enemies: [], night: false, clock: 0 });
    const out = t.host.step()?.get(0);
    if (!out) return;
    const state = runState(world(), 0),
      text = JSON.stringify(state);
    const news = text === run ? null : state;
    run = text;
    const late =
      Math.sin(++sent * 12.9898) * NET.jitter + (now % NET.stall.every < 1000 / TICK_RATE ? NET.stall.ms : 0);
    due = Math.max(due, now + NET.ms + late);
    inbox.push({
      due,
      deliver() {
        if (news) t.game.updateRun(news);
        t.link.onSnapshot(out.snapshot);
      },
    });
  };
  t.game.welcome(0, 2);
  /** One frame. Returns the tick that it shows. */
  const frame = (): number => {
    now += 1000 / hz;
    for (; ticks < (now * TICK_RATE) / 1000; ticks++) serve();
    while (inbox.length > 0 && inbox[0].due <= now) inbox.shift()!.deliver();
    t.game.frame(1 / hz);
    const f = t.drawn[0] as FrameData | null | undefined;
    return f ? f.a.tick + f.t * (f.b.tick - f.a.tick) : 0;
  };
  return { ...t, world, scenery, frame };
}

describe.each([60, 144, 200, 240])('a %i Hz y con una red mala', (hz) => {
  it('el paisaje pasa entero de un bioma a otro sin saltos, y lo que se ha visto no vuelve a pasar', () => {
    const { world, scenery, frame } = room(hz);
    const crossing = scenery.lands!.crossing;
    for (let i = 0; i < hz * 3; i++) frame();
    world().route = world().biome = Biome.Volcano;
    let shown = frame(),
      { border } = crossing,
      jump = 0,
      back = 0,
      frames = 0;
    for (; frames < hz * 90 && crossing.behind !== Biome.Volcano; frames++) {
      const next = frame();
      back = Math.max(back, shown - next);
      shown = next;
      if (scenery.crosses && border < 1e4) jump = Math.max(jump, border - crossing.border);
      // The last place where it was seen.
      if (scenery.crosses) ({ border } = crossing);
    }
    expect(back).toBe(0);
    expect(crossing.behind).toBe(Biome.Volcano);
    // It went all the way, out of the screen on the other side.
    expect(border).toBeLessThan(-FRAME.width / 2 - 140);
    // Half a second of land at most, which is what the longest cut of this network takes.
    expect(jump).toBeLessThan(34 / 2);
  });
});

it('la partida que empieza después de otra no se cruza: se dice en su primer fotograma, y solo en ese', () => {
  const { world, host, scenery, frame, drawn } = room(60);
  const crossing = scenery.lands!.crossing;
  const run = (frames: number): number => {
    let told = 0;
    for (let i = 0; i < frames; i++) {
      frame();
      if (drawn[0]?.anew) told++;
    }
    return told;
  };
  expect(run(120)).toBe(1);
  world().route = world().biome = Biome.Volcano;
  expect(run(60)).toBe(0);
  expect(crossing.crosses).toBe(true);
  world().phase = Phase.Lost;
  expect(run(60)).toBe(0);
  host.command(0, { t: 'restart' });
  // It would walk where the one before did.
  world().route = world().biome = Biome.Forest;
  expect(run(60)).toBe(1);
  expect(crossing).toMatchObject({ behind: Biome.Forest, crosses: false });
});
