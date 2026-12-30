import { BIOMES } from '@ce/shared';
import type { Assets } from '../art/atlas.ts';
import { PLAYER_COLORS } from '../art/drawings.ts';
import { Cloth, Pattern } from './cloth.ts';
import { calm, dice, picture, type Ending } from './common.ts';
import { praise } from './journal.ts';
import * as M from './motifs.ts';
import { GREEN_TONES, RED_TONES, relief } from './relief.ts';

export function tapestry(assets: Assets, ending: Ending): { cloth: Cloth; parts: HTMLElement[] } {
  const { won, log, roster } = ending;
  const w = Math.min(410, Math.floor((innerWidth - 40) / 3)),
    h = Math.min(236, Math.floor(innerHeight / 3) - 4);
  const mid = 126;
  const cloth = new Cloth({ w, h, torn: { bottom: 1, left: 2, right: 2 }, fringe: 5 });
  const p = new Pattern(w, h);
  p.frieze(M.TOPPING, 2, 3, w - 3)
    .frieze(M.TOPPING, h - 13, 3, w - 3, 6)
    .frieze('rrr.', mid, 12, w - 12);
  const n = log.days.length,
    room = w - 74,
    each = Math.min(92, Math.floor(room / Math.max(1, n)));
  const start = Math.round((w - 66 - each * n) / 2);
  const ground = 82;
  const notes: { x: number; day: (typeof log.days)[number]; i: number }[] = [];
  log.days.forEach((day, i) => {
    const x = start + i * each;
    const tones = [
      ['g', 'G'],
      ['m', 'N'],
      ['i', 'b'],
    ][day.biome] ?? ['g', 'G'];
    for (let u = 0; u < each; u++) {
      const v = ground + Math.round(Math.sin((x + u) * 0.1) * 1.5);
      for (let d = 0; d < 5; d++) if (d === 0 || (u + d) % 3) p.dot(x + u, v + d, tones[d ? 1 : 0]);
    }
    // By day, what they grew; by night, on a piece of dark thread, what came.
    const half = Math.round(each * 0.52);
    for (let u = half; u < each; u++)
      for (let v = 40; v < ground - 1 + Math.round(Math.sin((x + u) * 0.1) * 1.5); v++)
        if (Math.hypot((u - half - (each - half) / 2) / ((each - half) / 2), (v - ground) / 42) <= 1)
          p.dot(x + u, v, (u + v) % 7 === 0 && v < 60 && dice(u, v) > 0.7 ? 'Y' : 'V');
    p.stamp(M.LANDS[day.biome] ?? M.TREE, x + 3, ground - 8);
    p.stamp(M.SUN, x + 6, 48);
    p.stamp(M.MOON, x + half + ((each - half) >> 1) - 2, 45, 'Y');
    const crops = Math.min(6, Math.ceil((day.harvested + day.restless) / 3));
    for (let k = 0; k < crops; k++) p.stamp(M.CROPS[k % 3], x + 14 + (k % 3) * 8, ground - 7 - Math.floor(k / 3) * 8);
    const ticks = Math.min(4, Math.ceil(day.killed / 6));
    for (let k = 0; k < ticks; k++) p.stamp(M.TICK, x + half + 3 + (k % 2) * 13, ground - 8 - Math.floor(k / 2) * 8);
    notes.push({ x: x + each / 2, day, i });
  });
  // The beast at the end of the way, or where it fell.
  const bx = start + n * each + 4;
  for (let u = 0; u < 58; u++)
    for (let d = 0; d < 5; d++)
      if (d === 0 || (u + d) % 3)
        p.dot(bx - 4 + u, ground + d + (won ? Math.round(-u * 0.05) : 0), won ? (d ? 'G' : 'g') : d ? 'N' : 'm');
  if (won) {
    p.stamp(M.SUN, bx + 30, 42)
      .stamp(M.TREE, bx + 2, ground - 9)
      .stamp(M.TREE, bx + 40, ground - 11);
    p.stamp(M.beast(0).split('\n').slice(4, 22).join('\n'), bx + 2, ground - 19);
  } else
    p.stamp(
      M.beast(0)
        .split('\n')
        .slice(4, 22)
        .join('\n')
        .replace(/[yrop]/g, 'm')
        .replace(/[gl]/g, 'n'),
      bx + 2,
      ground - 17,
    );
  relief(
    p,
    won ? (roster.length > 1 ? 'Llegaron' : 'Llegaste') : 'La bestia cayó',
    w / 2,
    34,
    won ? RED_TONES : GREEN_TONES,
    { at: 'center', plants: won ? 0.5 : 0 },
  );
  // Each one, with the best of what they did.
  const good = roster.length > 1 ? praise(log, roster) : [];
  good.forEach(({ id }, i) => {
    const img = picture(
      assets,
      won ? 'player.cheer' : 'player.rest',
      1,
      ['legs', 'body', 'team', 'mark'],
      PLAYER_COLORS[id],
    );
    if (img) p.image(img, Math.round((w / good.length) * (i + 0.5)) - 38 - (img.width >> 1), mid + 38 - img.height);
  });
  const holder = document.createElement('div');
  holder.className = 'tapestry';
  holder.append(cloth.el);
  for (const { x, day, i } of notes) {
    const el = document.createElement('p');
    el.style.left = `${x * 3}px`;
    el.style.width = `${each * 3}px`;
    el.innerHTML = `<b>Día ${i + 1}</b> ${BIOMES[day.biome as 0]?.name ?? ''}<br>${day.harvested + day.restless} cosechadas, ${day.awakened} despiertas<br>${day.killed} enemigos`;
    holder.append(el);
  }
  good.forEach(({ id, text }, i) => {
    const el = document.createElement('div');
    el.className = 'one';
    el.style.left = `${Math.round((w / good.length) * (i + 0.5) - 20) * 3}px`;
    el.style.top = `${(mid + 16) * 3}px`;
    const one = roster.find((r) => r.id === id)!;
    el.append(
      Object.assign(document.createElement('b'), { textContent: one.name + (id === ending.me ? ' (tú)' : '') }),
      text,
    );
    holder.append(el);
  });
  holder.append(sums(ending, (good.length > 0 ? mid + 46 : mid + 14) * 3));
  cloth.sew(p, 3.2, 0.5);
  if (!calm.matches)
    holder.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(-20px 0 -20px 0)' }], {
      duration: 900,
      easing: 'cubic-bezier(.16,1,.3,1)',
    });
  return { cloth, parts: [holder] };
}

function sums({ log }: Ending, top: number): HTMLElement {
  const sum = (key: 'fired' | 'fed' | 'harvested' | 'restless' | 'awakened'): number =>
    log.days.reduce((n, d) => n + d[key], 0);
  const el = document.createElement('div');
  el.className = 'sums';
  el.style.top = `${top}px`;
  el.innerHTML =
    `<p><b>${sum('fired')}</b> disparados y <b>${sum('fed')}</b> para la bestia</p>` +
    `<p><b>${sum('harvested')}</b> cosechadas maduras, <b>${sum('restless')}</b> al límite, <b>${sum('awakened')}</b> despertaron</p>`;
  return el;
}
