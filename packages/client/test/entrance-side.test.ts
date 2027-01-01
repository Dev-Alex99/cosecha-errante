import { Container, Sprite, Texture, TextureSource } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import type { Assets } from '../src/art/atlas.ts';
import { CUTS, MOMENTS, shotAt } from '../src/entrance/script.ts';
import { DEEP } from '../src/entrance/country.ts';
import { Side } from '../src/entrance/side.ts';
import { packedClips } from './packed.ts';

/** The one that is stretched has four pixels on each side. */
const PX = new Texture({ source: new TextureSource({ width: 4, height: 4 }) });
const packed = packedClips(new TextureSource({ width: 2048, height: 2048 }));
const assets = { sprite: () => PX, clip: (name: string) => packed.get(name)! } as unknown as Assets;
const sideOf = (calm = false): Side => new Side(assets, calm);

/** All that is seen: where each thing is, with which drawing and in which colour. */
function seen(at: Container, out: string[] = []): string[] {
  if (!at.visible) return out;
  if (at instanceof Sprite) {
    const { x, y, width, height } = at.texture.frame;
    out.push([at.x, at.y, at.scale.x, at.scale.y, at.tint, x, y, width, height].join(' '));
  }
  for (const child of at.children) seen(child, out);
  return out;
}
const draw = (side: Side, time: number): string[] => {
  side.draw(shotAt(time), time, 1280, 720);
  const { x, y, scale } = side.root;
  return [`${x} ${y} ${scale.x}`, ...seen(side.root)];
};
/** Every moment that is seen from beside it, ten times in a second. */
const MOMENTS_SEEN = Array.from({ length: Math.floor((CUTS.feed - CUTS.hill) * 10) }, (_, i) => CUTS.hill + i / 10);

describe('la bestia de lado', () => {
  it('cada momento se ve igual venga de donde venga: hacia atrás, a saltos o de uno en uno', () => {
    const one = sideOf(),
      other = sideOf();
    const forwards = MOMENTS_SEEN.map((time) => draw(one, time));
    const backwards = MOMENTS_SEEN.toReversed().map((time) => draw(other, time));
    expect(backwards.toReversed()).toEqual(forwards);
  });

  it('nada está nunca en ninguna parte', () => {
    const side = sideOf();
    for (const time of MOMENTS_SEEN) expect(draw(side, time).join(' ')).not.toMatch(/NaN|undefined|Infinity/);
  });

  it('un segundo antes de la llamada todo está quieto, y con cada golpe tiembla', () => {
    const { stands, calls, slams, settles } = MOMENTS;
    const side = sideOf();
    /** How much the camera jumps from one frame to the next, at most, in those tenths of a second. */
    const jumps = (from: number, seconds: number): number => {
      let last = NaN,
        most = 0;
      for (let time = from; time < from + seconds; time += 1 / 60) {
        side.draw(shotAt(time), time, 1280, 720);
        const { x } = side.root;
        if (time > from) most = Math.max(most, Math.abs(x - last));
        last = x;
      }
      return most;
    };
    expect(jumps(calls - 0.5, 0.48)).toBeLessThan(2);
    expect([slams, settles, stands, calls].filter((blow) => jumps(blow + 0.02, 0.2) < 4)).toEqual([]);
  });

  it('quien pide menos movimiento no ve temblar nada', () => {
    const side = sideOf(true);
    side.draw('rises', MOMENTS.stands, 1280, 720);
    const { x } = side.root;
    side.draw('rises', MOMENTS.stands + 1 / 60, 1280, 720);
    expect(Math.abs(side.root.x - x)).toBeLessThan(2);
  });

  it.each([
    [390, 844],
    [2560, 1080],
    [1024, 768],
  ])('en una pantalla de %ix%i la tierra y el cielo llegan a los dos lados', (width, height) => {
    const side = sideOf();
    for (const time of [7, 10, 12, 16, 20, 22.5, 24]) {
      side.draw(shotAt(time), time, width, height);
      const { x, y } = side.root.toLocal({ x: 0, y: 0 }),
        end = side.root.toLocal({ x: width, y: height });
      const covers = (at: { x: number; y: number }): boolean =>
        side.root.children
          .flatMap((child) => [child, ...child.children])
          .some((child) => {
            if (!child.visible || !(child instanceof Sprite)) return false;
            const { minX, maxX, minY, maxY } = child.getLocalBounds();
            const { x: sx, y: sy, scale } = child;
            return (
              at.x >= sx + minX * scale.x &&
              at.x <= sx + maxX * scale.x &&
              // There is one row upside down.
              at.y >= sy + Math.min(minY * scale.y, maxY * scale.y) &&
              at.y <= sy + Math.max(minY * scale.y, maxY * scale.y)
            );
          });
      const inside = 0.5;
      for (const corner of [
        { x: x + inside, y: y + inside },
        { x: end.x - inside, y: y + inside },
        { x: x + inside, y: end.y - inside },
        { x: end.x - inside, y: end.y - inside },
      ])
        expect({ time, ...corner, covered: covers(corner) }).toEqual({ time, ...corner, covered: true });
    }
  });

  it('en una pantalla alta casi todo lo que hay bajo sus pies es tierra dibujada, y en una ancha no cambia nada', () => {
    /** Units of the land that has no drawing, over the bar of the words. */
    const bare = (time: number, width: number, height: number): number => {
      const side = sideOf();
      side.draw(shotAt(time), time, width, height);
      return side.root.toLocal({ x: 0, y: height * 0.88 }).y - DEEP * 2;
    };
    for (const time of [5, 10, 14, 17, 20, 22]) {
      expect(bare(time, 390, 844)).toBeLessThan(1);
      const side = sideOf();
      side.draw(shotAt(time), time, 1280, 720);
      expect(side.root.toLocal({ x: 0, y: 360 }).y).toBeGreaterThan(-140);
    }
  });

  it('sin los dibujos de las otras tierras sigue, con lo que haya', () => {
    const none = { timeline: packed.get('strip.firs')!.timeline, layers: {} };
    const poor = {
      sprite: () => PX,
      clip: (name: string) => (/^(sleeper|strip|floor|pillar)\./.test(name) ? none : packed.get(name)!),
    } as unknown as Assets;
    const side = new Side(poor, false);
    for (const time of MOMENTS_SEEN) expect(draw(side, time).length).toBeGreaterThan(20);
  });
});
