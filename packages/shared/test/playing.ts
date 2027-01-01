import { CROPS, Crop, World, type GuestId, type PlayerInput } from '../src/index.ts';

/** Of somebody who does nothing but that. */
export const input = (o: Partial<PlayerInput> = {}): PlayerInput => ({
  seq: 1,
  mx: 0,
  my: 0,
  ax: 100,
  ay: 0,
  buttons: 0,
  crop: 0,
  ...o,
});
export const run = (w: World, ticks: number): void => {
  for (let i = 0; i < ticks; i++) w.step();
};

/** Each one goes as somebody, stands where it says, and nobody comes. */
export function playing(...team: { guest: GuestId; x: number; y: number }[]): World {
  const w = new World(7);
  team.forEach(({ guest }, id) => {
    w.addPlayer(id);
    w.setGuest(id, guest);
  });
  w.start();
  Object.assign(w, { enemies: [], food: 40, stock: CROPS.map(() => 5) });
  team.forEach(({ x, y }, id) => Object.assign(w.players.get(id)!.mover, { x, y }));
  return w;
}
export const plant = (w: World, i: number, stage: number, t = 0): object =>
  Object.assign(w.plots[i], { stage, t, crop: Crop.Corn });
