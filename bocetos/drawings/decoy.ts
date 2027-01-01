import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { around, burst, cycle, film, shadow, wave, type Pose } from '../parts.ts';
import { SIZE, X, Y, blank } from '../plants.ts';
import { crown, root } from '../taproot.ts';

// A carved turnip with a light inside, as the lanterns of old: whoever comes from below cannot help but go and bite it.
const { fire: FIRE, soil: SOIL, linen: PALE, maw: MAW } = RAMPS;

function lit(turn: number, bites: number, up = 0): Pose {
  const body = blank(), glow = blank(), y = Y - 9 - up, lean = bites ? wave(turn) * 1.6 : 0;
  crown(body, X + lean, y - 6, 0.62, lean * 2);
  root(body, { x: X + lean, y, r: 9, long: up ? 11 : 4 });
  // Its face, and what is left of it.
  const carve = (color: any, on = body): void => {
    for (const side of [-1, 1]) on.poly([[X + lean + side * 1.4, y + 1], [X + lean + side * 5.8, y - 3.4], [X + lean + side * 6.2, y + 1.6]], color);
    on.poly([[X + lean - 5, y + 2.4], [X + lean + 5, y + 2.4], [X + lean + 2.6, y + 5], [X + lean - 2.6, y + 5]], color);
  };
  carve(MAW[0]);
  // The light is inside: a dark rim is left of what was cut.
  const light = FIRE[Math.round(turn * 4) % 2 ? 2 : 3];
  for (const side of [-1, 1]) glow.rect(X + lean + side * 4 - 1, y - 1, 2, 2, light);
  glow.rect(X + lean - 3, y + 3, 7, 1, light).rect(X + lean - 1, y + 4, 3, 1, FIRE[1]);
  for (let i = 0; i < bites; i++) {
    const [dx, dy] = [[-7, 3], [7, -2], [6, 5], [-6, -4]][i];
    body.ball(X + lean + dx, y + dy, 2.7, 2.4, [PALE[1], PALE[3]]); body.repaint((c, px, py) => Math.hypot(px - X - lean - dx * 1.3, py - y - dy * 1.3) < 2.6 ? null : c);
  }
  if (!up) around(5, 0.06).forEach((a, i) => body.ball(X + Math.cos(a * 6.28) * 9, Y + Math.sin(a * 6.28) * 2.6, 2.4 - (i % 2) * 0.5, 1.8, SOIL.slice(1, 4), { edge: INK }));
  return { ground: shadow(blank(), X, Y, 10), body, glow };
}
export default {
  pack: 'start', size: SIZE, feet: { x: X, y: Y }, outline: INK,
  clips: {
    fly: film(cycle(4, (t) => lit(t, 0, 14)), { ticks: 2, loop: true }),
    stuck: film(cycle(4, (t) => lit(t, 0)), { ticks: 5, loop: true }),
    bitten: film(cycle(4, (t) => lit(t, 3)), { ticks: 3, loop: true }),
    broken: film([0.1, 0.35, 0.6, 0.85].map((t) => ({ body: burst(blank(), X, Y - 7, t, { angles: around(10, 0.03), reach: 22, fall: 10, rise: 10, size: 3.4, ramp: PALE.slice(1) }), glow: burst(blank(), X, Y - 7, t, { angles: around(5, 0.1), reach: 15, rise: 12, fall: 2, size: 2, ramp: FIRE.slice(1) }) })), { ticks: 3 }),
  },
} satisfies EntityDrawing;
void SIGNS;
