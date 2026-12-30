import { BIOMES } from '@ce/shared';
import { PLAYER_COLORS } from '../art/drawings.ts';
import { clamp, dice, ease, picture, type Ending } from './common.ts';
import { praise } from './journal.ts';
import type { Sapling } from './savia.ts';
import { PALE, PETALS, shadow } from './savia-page.ts';
import { BARK, BLUE, DRY, PINK, RED, Root, Word, blossom, flower, glow, leaf, type Sprout } from './vines.ts';

const BLOOMS = [PINK, RED, BLUE] as const;

/** A tree with a branch for each day. If the beast did not arrive it is dry, and there is a seed at its foot. */
export function plantTree(at: Sapling, ending: Ending): HTMLElement {
  const { garden } = at,
    { w, h } = at.size,
    { won, log, roster, me } = ending;
  const box = document.createElement('div');
  box.className = 'tree';
  garden.plant('night', {
    key: `${w} ${h}`,
    seconds: 0.6,
    wait: 0,
    paint(g, t) {
      const img = at.keep(`end ${w} ${h}`, () =>
        shadow(w, h, (x, y) => 0.72 + Math.hypot((x - w / 2) / w, (y - h * 0.55) / h) * 0.3),
      );
      g.globalAlpha = t;
      g.drawImage(img, 0, 0);
      g.globalAlpha = 1;
    },
  });
  const words = won ? (roster.length > 1 ? 'Llegaron' : 'Llegaste') : 'La bestia cayó';
  const size = won ? 2.5 : 2;
  const title = new Word(words, w / 2, won ? 13 : 16, size, {
    bark: won ? PALE : DRY,
    wide: size * 1.12,
    sprouts: won,
    seed: 6,
  });
  garden.plant('title', {
    key: words,
    seconds: 1,
    wait: 2.1,
    paint: (g, t) => title.paint(g, t),
    live: (g, time, t) => (won && time % 4.8 < 1.6 ? title.shine(g, t, time, '#ffb465', '#fff4d0') : undefined),
  });
  const n = log.days.length;
  const foot = h - 82,
    crown = 74;
  const cx = w / 2;
  const trunk = new Root({
    points: [
      [cx - 4, foot + 24],
      [cx + 3, foot - 30],
      [cx - 4, foot - 90],
      [cx + 2, crown + 14],
      [cx, crown],
    ],
    wide: [8, 3],
    bark: won ? BARK : DRY,
    knots: 1.4,
  });
  const top = garden.time + 2;
  garden.plant('tree', {
    key: 'tree',
    seconds: 1.4,
    wait: 0.3,
    paint(g, t) {
      for (const side of [-1, 1])
        for (const k of [0, 1])
          new Root({
            points: [
              [cx, foot + 16],
              [cx + side * (18 + k * 12), foot + 22 + k * 3],
              [cx + side * (44 + k * 40), foot + 25 + k * 5],
            ],
            wide: [4.4, 1],
            bark: won ? BARK : DRY,
          }).paint(g, t * 1.6);
      trunk.paint(g, t);
    },
    ...(won && {
      live(g, time, t) {
        if (t < 1) return;
        trunk.sap(g, (time % 1.6) * 200, 26, '#ffb465', 1.6);
        // At the top, that of the arrival.
        const open = ease((garden.time - top) * 1.4);
        glow(g, cx, crown - 2, 44, '#efad34', open * 0.7);
        blossom(g, cx, crown - 2, 17, open, RED, 9);
      },
    }),
  });
  log.days.forEach((day, i) => {
    const side = i % 2 ? 1 : -1;
    const y = foot - 22 - ((foot - 34 - crown) / Math.max(1, n - 0.2)) * i;
    const reach = 126 - i * 5;
    const tip: [number, number] = [cx + side * reach, y - 16];
    const flowers = Math.min(9, Math.ceil((day.harvested + day.restless) / 5));
    const tones = BLOOMS[day.biome] ?? PINK;
    const sprouts: Sprout[] = Array.from({ length: 8 }, (_, k) => ({
      at: 0.22 + k * 0.1,
      side: k % 2 ? 1 : -1,
      size: 8 + dice(i, k) * 5,
    }));
    const branch = new Root({
      points: [[cx, y + 12], [cx + side * 34, y + 2], [cx + side * 80, y - 6], tip],
      wide: [4, 1.3],
      bark: won ? BARK : DRY,
      knots: 1.2,
      seed: i + 2,
      sprouts: won ? sprouts : [],
    });
    garden.plant(`day${i}`, {
      key: `${i}`,
      seconds: 0.8,
      wait: 0.75 + i * 0.32,
      paint(g, t) {
        branch.paint(g, t);
        for (let k = 0; k < flowers; k++) {
          const p = 0.3 + (k / 9) * 0.72;
          const open = ease((t - p) * 5 + 0.4);
          if (open <= 0) continue;
          const [x, v] = branch.line[Math.min(branch.length - 1, Math.floor(p * branch.length))];
          blossom(g, x, v + (k % 2 ? -7 : 5), 6.5, won ? open : 0.2, won ? tones : DRY, 7);
        }
      },
    });
    const p = document.createElement('p');
    p.className = side < 0 ? 'left' : 'right';
    p.style.top = `${(y - 30) * 2}px`;
    p.style[side < 0 ? 'right' : 'left'] = `calc(50% + ${(reach + 12) * 2}px)`;
    p.style.animationDelay = `${1.3 + i * 0.32}s`;
    p.innerHTML = `<b>Día ${i + 1}</b> ${BIOMES[day.biome as 0]?.name ?? ''}<br>${day.harvested + day.restless} cosechadas, ${day.awakened} despiertas<br>${day.killed} enemigos`;
    box.append(p);
  });
  if (!won)
    garden.plant('seed', {
      key: 'seed',
      seconds: 0.6,
      wait: 2.6,
      paint: () => {},
      live(g, time, t) {
        const beat = Math.max(0, 1 - (time % 1.6) * 2);
        glow(g, cx, foot + 32, 30 + beat * 6, '#f4683d', t);
        blossom(g, cx, foot + 32, 7, 0.1, RED, 5);
        leaf(g, cx, foot + 27, -1.1, 9 * clamp(t));
      },
    });
  const sum = (key: 'fired' | 'fed' | 'harvested' | 'restless' | 'awakened'): number =>
    log.days.reduce((a, d) => a + d[key], 0);
  const sums = document.createElement('div');
  sums.className = 'sums';
  sums.innerHTML = `<p><b>${sum('fired')}</b> disparados y <b>${sum('fed')}</b> para la bestia</p><p><b>${sum('harvested')}</b> cosechadas maduras, <b>${sum('restless')}</b> al límite, <b>${sum('awakened')}</b> despertaron</p>`;
  box.append(sums);
  if (roster.length > 1)
    praise(log, roster).forEach(({ id, text }, i, all) => {
      const x = Math.round(w * [0.07, 0.29, 0.62, 0.84][i + (all.length === 2 && i === 1 ? 1 : 0)]),
        y = h - 42;
      const who = picture(
        at.view.assets,
        won ? 'player.cheer' : 'player.rest',
        1,
        ['legs', 'body', 'team', 'mark'],
        PLAYER_COLORS[id],
      );
      garden.plant(`one${i}`, {
        key: `${id}`,
        seconds: 0.6,
        wait: 2.4 + i * 0.2,
        paint(g, t) {
          const img = flower(17, ease(t), PETALS[id], 8, '#ffeb9c');
          g.drawImage(img, x - (img.width >> 1), y - (img.height >> 1));
          if (who && t > 0.5) g.drawImage(who, x - (who.width >> 1), y + 12 - who.height);
        },
      });
      const el = document.createElement('div');
      el.className = 'one';
      el.style.left = `${(x + 22) * 2}px`;
      el.style.top = `${(y - 14) * 2}px`;
      const one = roster.find((r) => r.id === id)!;
      el.append(
        Object.assign(document.createElement('b'), { textContent: one.name + (id === me ? ' (tú)' : '') }),
        text,
      );
      box.append(el);
    });
  return box;
}
