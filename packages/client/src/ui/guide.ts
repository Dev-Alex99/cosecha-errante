import { Deed, MOUTH, PLOTS, Stage, type Snapshot } from '@ce/shared';
import type { Scenery, Sight } from '../veil.ts';
import { clamp, ease } from './common.ts';
import type { Growth } from './growths.ts';
import { Garden } from './growths.ts';
import { INK, disc, flower, glow, GOLD, leaf } from './vines.ts';

// Prototype of the interface (#149): the guide (#104). One thing at a time, where it is done, and it goes when it is
// done. With `?guia`.

type P = readonly [x: number, y: number];
interface Lesson {
  text: string;
  /** In the world. More than one: there is something to decide. */
  goals: (s: Snapshot, x: number, y: number) => readonly P[];
  /** `did`: what this player has just started to do. */
  done: (s: Snapshot, did: number) => boolean;
}
const nearest = (s: Snapshot, x: number, y: number, stage: number): readonly P[] => {
  let best = -1,
    far = Infinity;
  s.plots.forEach((plot, i) => {
    const d = Math.hypot(PLOTS[i].x - x, PLOTS[i].y - y);
    if (plot.stage === stage && d < far) [best, far] = [i, d];
  });
  return best < 0 ? [] : [[PLOTS[best].x, PLOTS[best].y]];
};
const threat = (s: Snapshot, x: number, y: number): P[] => {
  const all = [...s.enemies.values()].toSorted((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
  return all.length > 0 ? [[all[0].x, all[0].y]] : [];
};
export const LESSONS: Readonly<Record<string, Lesson>> = {
  comer: { text: 'E · Dale maíz a la bestia', goals: () => [[MOUTH.x, MOUTH.y]], done: (_, did) => did === Deed.Feed },
  plantar: {
    text: 'E · Planta en la tierra',
    goals: (s, x, y) => nearest(s, x, y, Stage.Empty),
    done: (_, did) => did === Deed.Plant,
  },
  regar: {
    text: 'E · Riega la semilla',
    goals: (s, x, y) => nearest(s, x, y, Stage.Dry),
    done: (_, did) => did === Deed.Water,
  },
  esperar: {
    text: 'E · Cosecha ya, o espera el doble',
    goals: (s, x, y) => {
      const ripe = nearest(s, x, y, Stage.Ripe);
      return ripe.length > 0 ? ripe : nearest(s, x, y, Stage.Restless);
    },
    done: (_, did) => did === Deed.Harvest,
  },
  elegir: {
    text: 'Clic derecho · Dispáralo, o guárdalo para ella',
    goals: (s, x, y) => {
      const near = threat(s, x, y);
      return near.length > 0 ? [...near, [MOUTH.x, MOUTH.y]] : [];
    },
    done: (_, did) => did === Deed.Use || did === Deed.Feed,
  },
};

export class Guide {
  private readonly garden: Garden;
  private readonly sewn: boolean;
  private readonly tag = document.createElement('p');
  private readonly left: string[];
  private shown = '';
  private since = 0;
  private doing: number = Deed.None;
  private from: P = [0, 0];
  private ends: readonly P[] = [];
  private view: { me: Scenery; sight: Sight } | null = null;

  constructor(lessons: readonly string[], style: string) {
    this.left = [...lessons];
    this.sewn = style === 'bordado';
    this.garden = new Garden('guide');
    this.tag.id = 'lesson';
    this.tag.setAttribute('role', 'status');
    document.querySelector('#hud')!.prepend(this.garden.el, this.tag);
    addEventListener('resize', () => this.garden.fit());
  }
  see(me: Scenery, sight: Sight): void {
    this.view = { me, sight };
  }
  frame(dt: number, s: Snapshot | null, playing: boolean, now: number): void {
    const { view, garden } = this;
    if (!s || !view || !playing) return;
    const { me: own, sight } = view;
    const did = now === this.doing ? Deed.None : now;
    this.doing = now;
    const lesson = LESSONS[this.left[0]];
    const goals = lesson?.goals(s, own.x, own.y) ?? [];
    if (lesson && this.shown === lesson.text && lesson.done(s, did)) this.left.shift();
    const text = LESSONS[this.left[0]] === lesson && goals.length > 0 ? lesson.text : '';
    if (text !== this.shown) {
      this.shown = text;
      this.since = garden.time;
      this.tag.textContent = text;
      this.tag.classList.toggle('on', text !== '');
    }
    const at = ([x, y]: P): P => [((x - sight.x) * sight.scale) / 2, ((y - sight.y) * sight.scale) / 2];
    if (text) {
      this.from = at([own.x, own.y + 8]);
      const ends = (this.ends = goals.map((goal) => this.inside(at(goal))));
      garden.plant('way', { key: 'way', seconds: 0.45, wait: 0, paint: () => {}, live: this.live });
      const [x, y] = ends[0];
      const half = this.tag.offsetWidth / 2 + 8;
      this.tag.style.translate = `${Math.round(clamp(x * 2, half, innerWidth - half) - half + 8)}px ${Math.round(clamp(Math.min(y, goals.length > 1 ? this.from[1] - 14 : y) * 2 - 92, 130, innerHeight - 200))}px`;
    } else garden.pull('way', 0.2);
    garden.step(dt, false);
  }
  /** What is out of the screen is marked at its edge. */
  private inside([x, y]: P): P {
    const { width: w, height: h } = this.garden;
    return [clamp(x, 16, w - 16), clamp(y, 56, h - 60)];
  }
  private readonly live: NonNullable<Growth['live']> = (g, time, t) => {
    const { from, ends } = this;
    const age = time - this.since;
    ends.forEach(([x, y], k) => {
      const [dx, dy] = [x - from[0], y - from[1]];
      const long = Math.hypot(dx, dy);
      const bend = Math.min(20, long * 0.16) * (k ? -1 : 1);
      const point = (p: number): P => {
        const c = Math.sin(p * Math.PI) * bend;
        return [from[0] + dx * p - (dy / long) * c, from[1] + dy * p + (dx / long) * c];
      };
      const n = Math.floor(long * clamp(age * 2.2) * t);
      if (this.sewn) this.stitch(g, point, long, n, [x, y], time, t);
      else this.sprout(g, point, long, n, [x, y], time, t);
    });
    // Never over what is read.
    const { left, top, width, height } = this.tag.getBoundingClientRect();
    g.clearRect(left / 2, top / 2, width / 2, height / 2);
  };
  /** A red thread on the ground, pulled towards there. */
  private stitch(
    g: CanvasRenderingContext2D,
    point: (p: number) => P,
    long: number,
    n: number,
    [x, y]: P,
    time: number,
    t: number,
  ): void {
    const run = Math.floor(time * 14) % 9;
    for (const [color, off] of [
      [INK, 1],
      ['#dd3f55', 0],
      ['#ff7a63', -0.5],
    ] as const) {
      g.fillStyle = color;
      for (let i = 12; i < n - 14; i++) {
        if ((((i - run) % 9) + 9) % 9 > 5) continue;
        const [u, v] = point(i / long);
        if (off === -0.5) g.fillRect(Math.round(u), Math.round(v) - 1, 1, 1);
        else disc(g, u, v + off, off ? 1.6 : 1.1);
      }
    }
    if (n < long - 2) return;
    // Four stitches around it, that open and close.
    const r = 15 + Math.sin(time * 5) * 1.6;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + time * 0.5;
      if (i % 2) continue;
      const [u, v] = [Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r * 0.72)];
      g.globalAlpha = t;
      for (const [dx, dy] of [
        [0, 0],
        [1, 1],
        [2, 2],
        [2, 0],
        [0, 2],
      ]) {
        g.fillStyle = INK;
        g.fillRect(u + dx - 1, v + dy, 1, 1);
        g.fillStyle = dx === dy ? '#fff4d0' : '#dd3f55';
        g.fillRect(u + dx - 1, v + dy - 1, 1, 1);
      }
      g.globalAlpha = 1;
    }
  }
  /** Its sap runs under the grass, and small leaves come out by its way. */
  private sprout(
    g: CanvasRenderingContext2D,
    point: (p: number) => P,
    long: number,
    n: number,
    [x, y]: P,
    time: number,
    t: number,
  ): void {
    for (let i = 14; i < n - 10; i += 11) {
      const [u, v] = point(i / long),
        [a, b] = point((i + 2) / long);
      const angle = Math.atan2(b - v, a - u);
      const k = ease((n - i) / 24) * t;
      leaf(g, u, v, angle + (i % 2 ? 0.7 : -0.7), 7 * k);
    }
    for (let i = 10; i < n - 6; i++) {
      const wave = Math.sin(i * 0.13 - time * 8);
      if (wave < 0.1) continue;
      const [u, v] = point(i / long);
      g.fillStyle = wave > 0.75 ? '#fff4d0' : wave > 0.4 ? '#ffb465' : '#db6628';
      disc(g, u, v, wave > 0.6 ? 1.4 : 0.8);
    }
    if (n < long - 2) return;
    glow(g, x, y, 34, '#efad34', (0.55 + Math.sin(time * 4) * 0.15) * t);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + time * 0.4;
      const img = flower(4.5, 0.6 + Math.sin(time * 3 + i) * 0.4, GOLD, 5);
      g.drawImage(
        img,
        Math.round(x + Math.cos(a) * 19 - img.width / 2),
        Math.round(y + Math.sin(a) * 13 - img.height / 2),
      );
    }
  }
}
