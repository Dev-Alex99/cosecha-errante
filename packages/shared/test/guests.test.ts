import { describe, expect, it } from 'vitest';
import {
  Awakened,
  Btn,
  Crop,
  Deed,
  Guest,
  PLAYER,
  PLOTS,
  Phase,
  RUNS,
  Stage,
  TICK_RATE,
  decodeSnapshot,
  encodeSnapshot,
  type CropKind,
  type World,
} from '../src/index.ts';
import { input, plant, playing, run } from './playing.ts';

describe('el cabrero', () => {
  /** An awakened plant that far from the first one. */
  const wakes = (w: World, x: number, y: number) => w.spawnEnemy(Awakened.Corn, x, y, true)!;
  const goes = (w: World, ticks = 20): string => {
    const [e] = w.enemies;
    run(w, ticks);
    return e.state;
  };

  it('lo que despierta va a por él desde el doble de lejos, y no al corazón', () => {
    for (const [guest, far, isLoose] of [
      [Guest.Usual, 119, false],
      [Guest.Usual, 130, true],
      [Guest.Goatherd, 235, false],
      [Guest.Goatherd, 260, true],
    ] as const) {
      const w = playing({ guest, x: 150, y: 0 });
      wakes(w, 150 - far, 0);
      expect(goes(w, 1) === 'loose', `${guest} ${far}`).toBe(isLoose);
    }
  });

  it('le sigue a él aunque haya alguien más cerca, pero no si ha caído', () => {
    const w = playing({ guest: Guest.Usual, x: 40, y: 0 }, { guest: Guest.Goatherd, x: -140, y: 0 });
    const plant = wakes(w, 60, 0);
    w.players.get(0)!.invuln = 999;
    run(w, 10);
    expect(plant.x).toBeLessThan(60);
    Object.assign(w.players.get(1)!, { downed: true });
    plant.x = 140;
    run(w, 1);
    expect(plant.state).toBe('walk');
    plant.x = 200;
    run(w, 1);
    expect(plant.state).toBe('loose');
  });

  it('a quien no está o no lo oye desde allí no lo sigue, y los demás siguen como siempre', () => {
    for (const [x, absent] of [
      [-100, true],
      [-250, false],
    ] as const) {
      const w = playing({ guest: Guest.Usual, x: 110, y: 120 }, { guest: Guest.Goatherd, x, y: 120 });
      w.players.get(0)!.invuln = 999;
      const plant = wakes(w, 0, 120);
      w.setAbsent(1, absent);
      run(w, 10);
      expect([plant.state, plant.x > 0]).toEqual(['walk', true]);
    }
  });

  it('si van dos, sigue al más cercano de los dos, y al otro si ese cae', () => {
    const w = playing(
      { guest: Guest.Goatherd, x: 150, y: 0 },
      { guest: Guest.Goatherd, x: -120, y: 0 },
      { guest: Guest.Usual, x: 50, y: 60 },
    );
    for (const p of w.players.values()) p.invuln = 999;
    const plant = wakes(w, 40, 0);
    run(w, 10);
    expect(plant.x).toBeGreaterThan(40);
    w.players.get(0)!.downed = true;
    const { x } = plant;
    run(w, 10);
    expect(plant.x).toBeLessThan(x);
  });
});

describe('la golosa', () => {
  const press = (w: World, crop: CropKind, buttons: number = Btn.Interact): void => {
    w.applyInput(0, input({ crop, buttons }));
    w.step();
  };
  /** The key goes up for as long as it takes to be able to do something else. */
  const rests = (w: World): void => {
    for (let i = 0; i <= PLAYER.interactCooldown; i++) press(w, Crop.Corn, 0);
  };
  const hungry = (hp = 50): World => {
    const w = playing({ guest: Guest.Glutton, x: 0, y: 60 });
    w.players.get(0)!.hp = hp;
    return w;
  };

  it('el maíz la cura; entera no gasta ninguno', () => {
    const w = hungry();
    press(w, Crop.Corn);
    expect([Math.round(w.players.get(0)!.hp), w.stock[Crop.Corn], w.food <= 40]).toEqual([70, 4, true]);
    expect(decodeSnapshot(encodeSnapshot(w)).players[0]).toMatchObject({ deed: Deed.Eat, deedCrop: Crop.Corn });
    const whole = hungry(100);
    press(whole, Crop.Corn);
    expect(whole.stock[Crop.Corn]).toBe(5);
  });

  it('el chile la hace correr cuatro segundos, y mientras dura no gasta otro', () => {
    const w = hungry();
    press(w, Crop.Chili);
    const { mover } = w.players.get(0)!;
    const walked = (): number => {
      const { x } = mover;
      w.applyInput(0, input({ mx: 127 }));
      return mover.x - x;
    };
    expect(decodeSnapshot(encodeSnapshot(w)).players[0].run).toBe(mover.run);
    const runs = walked();
    rests(w);
    press(w, Crop.Chili);
    expect(w.stock[Crop.Chili]).toBe(4);
    for (let i = 0; i < 4 * TICK_RATE; i++) w.applyInput(0, input());
    expect(mover.run).toBe(0);
    expect(runs / walked()).toBeCloseTo(RUNS);
  });

  it('con la calabaza no le duele el golpe siguiente, y el otro sí', () => {
    const w = hungry();
    const p = w.players.get(0)!,
      isSeenGuarded = (): boolean => decodeSnapshot(encodeSnapshot(w)).players[0].guarded;
    expect(isSeenGuarded()).toBe(false);
    press(w, Crop.Pumpkin);
    expect(isSeenGuarded()).toBe(true);
    rests(w);
    press(w, Crop.Pumpkin);
    expect(w.stock[Crop.Pumpkin]).toBe(4);
    p.hp = 50;
    w.hurtPlayer(p, 30);
    expect([p.hp, p.guarded]).toEqual([50, false]);
    // It leaves the same respite as any other.
    w.hurtPlayer(p, 30);
    expect(p.hp).toBe(50);
    p.invuln = 0;
    w.hurtPlayer(p, 30);
    expect(p.hp).toBe(20);
  });

  it('la cebolla la hace llorar, y riega las dos parcelas secas más cercanas', () => {
    const w = hungry();
    w.seeds = [Crop.Corn, Crop.Chili, Crop.Onion];
    // In front of the first bed, whose three plots are close. Those of the others are not.
    Object.assign(w.players.get(0)!.mover, { x: PLOTS[1].x - 4, y: PLOTS[1].y + 30 });
    press(w, Crop.Onion);
    expect(w.stock[Crop.Onion]).toBe(5);
    // What is far away or under the ice is not reached by any tear.
    rests(w);
    plant(w, 3, Stage.Dry);
    Object.assign(plant(w, 1, Stage.Dry), { frozen: true });
    press(w, Crop.Onion);
    expect([w.stock[Crop.Onion], w.plots[1].stage, w.plots[3].stage]).toEqual([5, Stage.Dry, Stage.Dry]);
    rests(w);
    for (const i of [0, 1, 2, 3]) Object.assign(plant(w, i, Stage.Dry), { frozen: false });
    press(w, Crop.Onion);
    expect(w.stock[Crop.Onion]).toBe(4);
    expect(w.plots.slice(0, 4).map(({ stage }) => stage)).toEqual([Stage.Growing, Stage.Growing, Stage.Dry, Stage.Dry]);
    // At the end of the journey, it is told as nothing that the farm was given.
    w.phase = Phase.Lost;
    expect(w.tale().players[0].deeds).toMatchObject({ planted: 0, watered: 0, fed: 0, harvested: 0 });
  });

  it('de día se cura sola tres veces más despacio que los demás', () => {
    const w = playing({ guest: Guest.Glutton, x: 0, y: 60 }, { guest: Guest.Usual, x: 0, y: -60 });
    for (const p of w.players.values()) p.hp = 50;
    run(w, TICK_RATE);
    expect([...w.players.values()].map(({ hp }) => Math.round(hp))).toEqual([51, 53]);
  });

  it('pide una pulsación para cada unidad, y nadie más come', () => {
    const w = hungry(10);
    for (let i = 0; i < 40; i++) press(w, Crop.Corn);
    expect(w.stock[Crop.Corn]).toBe(4);
    const usual = playing({ guest: Guest.Usual, x: 0, y: 60 });
    usual.players.get(0)!.hp = 50;
    press(usual, Crop.Corn);
    expect(usual.stock[Crop.Corn]).toBe(5);
  });

  it('al caer deja de correr', () => {
    const w = hungry();
    press(w, Crop.Chili);
    w.hurtPlayer(w.players.get(0)!, 999);
    expect(w.players.get(0)!.mover.run).toBe(0);
  });
});
