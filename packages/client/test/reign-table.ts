import { afterEach, beforeEach, vi } from 'vitest';
import { Leg, World, decodeSnapshot, encodeSnapshot, type Snapshot } from '@ce/shared';
import { growAll } from '../src/growth/living.ts';
import { Reign } from '../src/reign.ts';
import { Fake } from './fake.ts';
import { Pixels } from './interface.ts';

/** From where to where that part of the root is seen, in the pixels of what tells. */
export const seen = (box: Fake, tag: string): [number, number] => {
  const clip = String(box.children[0].children.find((one) => one.tag === tag)!.style.clipPath),
    [, right, left = '0'] = /inset\(0 ([\d.]+)% 0 ([\d.]+)/.exec(clip)!;
  return [(Number(left) * 242) / 100 - 11, 242 - (Number(right) * 242) / 100 - 11].map(Math.round) as [number, number];
};
export const hasNone = ([from, to]: [number, number]): boolean => to <= from || to < 0;

/** A page where the life of a boss fits, for each of the tests there. */
export function stage() {
  const page = new Map<string, Fake>();
  let isCalm = false;
  beforeEach(() => {
    vi.useFakeTimers();
    page.clear();
    isCalm = false;
    const at = (sel: string): Fake => page.get(sel) ?? page.set(sel, new Fake()).get(sel)!;
    Object.assign(at('#beast'), { getBoundingClientRect: () => ({ right: 240, width: 224 }) });
    Object.assign(at('#trip'), { getBoundingClientRect: () => ({ left: 980 }) });
    vi.stubGlobal('document', { querySelector: at, createElement: (tag: string) => new Fake(tag), body: at('body') });
    vi.stubGlobal('ImageData', Pixels);
    vi.stubGlobal('matchMedia', () => ({ matches: isCalm }));
    vi.stubGlobal('innerWidth', 1280);
    vi.stubGlobal('innerHeight', 720);
  });
  afterEach(() => {
    growAll(9);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const table = () => {
    const box = new Fake();
    Object.assign(box, { getBoundingClientRect: () => ({ bottom: 56 }) });
    const moves = vi.fn<() => void>();
    const reign = new Reign(box as unknown as HTMLElement, moves);
    const w = new World(1);
    w.addPlayer(0);
    w.start();
    w.enemies = [];
    Object.assign(w, { leg: Leg.LastNight, night: true });
    const see = (word = '', change: Partial<Snapshot> = {}): void =>
      reign.see({ ...decodeSnapshot(encodeSnapshot(w)), ...change }, word);
    /** Frame by frame. */
    const pass = (seconds: number, word = ''): void => {
      for (let i = 0; i < seconds * 30; i++) {
        vi.advanceTimersByTime(1000 / 30);
        w.tick++;
        see(word);
      }
    };
    const isOut = (): boolean => box.classList.contains('on');
    const name = (): string => box.children.at(-1)?.textContent ?? '';
    return { box, reign, moves, w, see, pass, isOut, name };
  };
  return { page, table, calm: () => void (isCalm = true) };
}
