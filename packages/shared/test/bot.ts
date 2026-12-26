import {
  BEAST,
  Btn,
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
    if (fd < 85 && ENEMIES[foe.kind].hp > 25 && w.tick % reaction === 0) {
      input.crop = w.stock[Crop.Corn] > 2 ? Crop.Corn : Crop.Chili;
      input.buttons |= Btn.Use;
    }
    const danger = foe.kind === EnemyKind.Pumpkin ? 62 : 34;
    if (fd < danger) {
      go(2 * x - foe.x, 2 * y - foe.y, 0);
      if (w.tick % reaction === 0) input.buttons |= Btn.Dash;
      return input;
    }
  }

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

  const foodStock = CROPS.map((c, i) => c.food * w.stock[i]);
  const hungry = w.food < BEAST.foodMax - 30 && p.id === Math.min(...w.players.keys());
  if (hungry && Math.max(...foodStock) > 0 && w.stock.reduce((a, b) => a + b) > 4) {
    input.crop = foodStock.indexOf(Math.max(...foodStock));
    if (go(MOUTH.x, MOUTH.y, 20)) input.buttons |= Btn.Interact;
    return input;
  }

  let best = -1,
    score = Infinity;
  for (let i = 0; i < PLOTS.length; i++) {
    const s = w.plots[i].stage;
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
