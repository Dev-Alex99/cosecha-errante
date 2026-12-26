import {
  BEAST,
  Btn,
  CHILI_CONE,
  CROPS,
  Crop,
  ENEMIES,
  EnemyKind,
  MOUTH,
  PLOTS,
  Stage,
  type Player,
  type PlayerInput,
  type World,
} from '../src/index.ts';

/** Bot de habilidad media: pelea lo cercano, cosecha, alimenta y replanta. Sirve para medir equilibrio. */
export function botInput(w: World, p: Player, seq: number, reaction: number): PlayerInput {
  const { x, y } = p.mover;
  const input: PlayerInput = { seq, mx: 0, my: 0, ax: 0, ay: 0, buttons: 0, crop: p.crop };
  const go = (tx: number, ty: number, stop = 6): boolean => {
    const d = Math.hypot(tx - x, ty - y);
    if (d <= stop) return true;
    input.mx = Math.round(((tx - x) / d) * 127);
    input.my = Math.round(((ty - y) / d) * 127);
    return false;
  };

  let foe = null,
    fd = 150;
  for (const e of w.enemies) {
    const d = Math.hypot(e.x - x, e.y - y);
    if (d < fd) {
      fd = d;
      foe = e;
    }
  }
  if (foe) {
    // Error de puntería, para no simular a un jugador perfecto.
    input.ax = Math.round(foe.x + Math.sin(w.tick * 0.31 + p.id) * 9);
    input.ay = Math.round(foe.y + Math.cos(w.tick * 0.23 + p.id) * 9);
    input.buttons |= Btn.Fire;
    // With the store full, it shoots at anything: whatever else it harvests would fall to the ground.
    const worth = ENEMIES[foe.kind].hp > 25 || w.room() === 0;
    // What there is most of, of what reaches that far.
    const near = w.stock.map((n, crop) => (fd < (crop === Crop.Chili ? CHILI_CONE.range : 130) ? n : 0));
    if (worth && w.tick % reaction === 0 && Math.max(...near) > 0) {
      input.crop = near.indexOf(Math.max(...near));
      input.buttons |= Btn.Use;
    }
    const danger = foe.kind === EnemyKind.Pumpkin ? 62 : 34;
    if (fd < danger) {
      go(2 * x - foe.x, 2 * y - foe.y, 0);
      if (w.tick % reaction === 0) input.buttons |= Btn.Dash;
      return input;
    }
  }

  const feeder = p.id === Math.min(...w.players.keys());
  const foodStock = CROPS.map((c, i) => c.food * w.stock[i]);
  const units = w.stock.reduce((a, b) => a + b);
  const feed = (): PlayerInput => {
    input.buttons &= ~Btn.Use;
    input.crop = foodStock.indexOf(Math.max(...foodStock));
    if (go(MOUTH.x, MOUTH.y, 20)) input.buttons |= Btn.Interact;
    return input;
  };
  // The bar of the food blinks in red: nothing else matters more.
  if (feeder && w.food < 20 && units > 0) return feed();

  // Si muerden el corazón, defenderlo va antes que la granja (la mitad del equipo acude).
  const besieged = w.enemies.some((e) => Math.hypot(e.x, e.y) < 45);
  if (besieged && p.id % 2 === 0) {
    go(0, 0, 75);
    return input;
  }

  for (const o of w.players.values())
    if (o.downed && !o.absent && o !== p) {
      go(o.mover.x, o.mover.y, 14);
      return input;
    }

  if (feeder && w.food < BEAST.foodMax - 30 && units > 2) return feed();

  const loose = w.room() > 0 ? w.pickups.find((k) => Math.hypot(k.x - x, k.y - y) < 80) : undefined;
  if (loose) {
    go(loose.x, loose.y, 2);
    return input;
  }

  const planted = w.plots.filter((plot) => plot.stage !== Stage.Empty).length;
  let best = -1,
    score = Infinity;
  for (let i = 0; i < PLOTS.length; i++) {
    const s = w.plots[i].stage;
    if (s === Stage.Ripe && w.room() === 0) continue;
    // One person cannot look after them all.
    if (s === Stage.Empty && planted >= 8 * w.players.size) continue;
    if (s === Stage.Growing || i % w.players.size !== [...w.players.keys()].indexOf(p.id)) continue;
    const pr = s === Stage.Restless ? 0 : s === Stage.Ripe ? 60 : s === Stage.Dry ? 90 : 140;
    const v = pr + Math.hypot(PLOTS[i].x - x, PLOTS[i].y - y);
    if (v < score) {
      score = v;
      best = i;
    }
  }
  if (best >= 0) {
    if (w.plots[best].stage === Stage.Empty) input.crop = best % CROPS.length;
    if (go(PLOTS[best].x, PLOTS[best].y)) input.buttons |= Btn.Interact;
  }
  return input;
}
