import { describe, expect, it } from 'vitest';
import {
  Btn,
  Building,
  Crop,
  MAX_ENEMIES,
  OFFERED,
  UPGRADES,
  Upgrade,
  computeStats,
  sec,
  worksOf,
  type CropKind,
  type World,
} from '../src/index.ts';
import { SCENARIOS, buildWorld, type ScenarioName } from '../src/scenarios.ts';

// What each scenario of the workshop has to show, which is what `pnpm ver` looks at.

const { SlowFire, OakSling } = Upgrade;
const open = (name: ScenarioName): World => buildWorld(SCENARIOS[name]);
let seq = 0;
function press(w: World, buttons: number, at: { x: number; y: number }, crop: CropKind = Crop.Corn, ticks = 1): void {
  for (let i = 0; i < ticks; i++) {
    w.applyInput(0, { seq: ++seq, mx: 0, my: 0, ax: at.x, ay: at.y, buttons: i === 0 ? buttons : 0, crop });
    w.step();
  }
}

describe('los escenarios del taller', () => {
  it('mejoras-taller ofrece de día dos de las suyas y una de siempre, con el almacén lleno y nadie a quien combatir', () => {
    const w = open('mejoras-taller'),
      { offer, mover } = w.players.get(0)!;
    expect(offer.map((id) => UPGRADES[id].crafted !== undefined)).toEqual([false, true, true]);
    expect(offer.every((id) => OFFERED.includes(id))).toBe(true);
    expect([w.night, w.enemies.length, w.shell().crafts, w.room()]).toEqual([false, 0, 1, 0]);
    // Under the cards and out of the heart.
    expect(mover.y).toBeGreaterThan(40);
  });

  it('en fuego-lento una llamarada prende a dos, y ellos se lo pasan a otros antes de apagarse', () => {
    const w = open('fuego-lento');
    expect([w.night, w.players.get(0)!.upgrades]).toEqual([true, [SlowFire]]);
    press(w, Btn.Use, { x: -120, y: 42 }, Crop.Chili);
    const lit = (): number => w.enemies.filter(({ embers, burn }) => embers && burn > 0).length;
    expect(lit()).toBe(2);
    let most = 0;
    for (let i = 0; i < computeStats([SlowFire]).burnTicks - 5; i++) {
      press(w, 0, { x: 0, y: 0 });
      most = Math.max(most, lit());
    }
    expect(most).toBeGreaterThan(2);
    // Whoever has caught it goes out with the one that it came from, and outlives it: it has to be seen to go out.
    expect(w.enemies.filter(({ embers, burn }) => embers && burn > 0).length).toBeGreaterThan(1);
  });

  it('en honda-roble la primera piedra da a alguien', () => {
    const w = open('honda-roble'),
      before = w.enemies.reduce((sum, { hp }) => sum + hp, 0);
    expect(w.players.get(0)!.upgrades).toEqual([OakSling]);
    press(w, Btn.Fire, { x: 0, y: 28 }, Crop.Corn, sec(0.7));
    expect(before - w.enemies.reduce((sum, { hp }) => sum + hp, 0)).toBeCloseTo(7);
  });

  it('en brasas-48 arden todos los que caben, y aguantan lo que se tarda en medir', () => {
    const w = open('brasas-48');
    press(w, 0, { x: 0, y: 0 }, Crop.Corn, sec(10));
    expect(w.enemies.filter(({ embers, burn }) => embers && burn > 0).length).toBe(MAX_ENEMIES);
  });

  it('en taller-4 cada uno lleva otra cosa, y se les ve separados', () => {
    const all = [...open('taller-4').players.values()];
    expect(new Set(all.map(({ upgrades }) => upgrades.join())).size).toBe(4);
    const xs = all.map(({ mover }) => mover.x);
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(30);
  });

  it('en taller falta la reliquia y un maíz: con dos pulsaciones está en pie', () => {
    const w = open('taller');
    expect(worksOf(w.village, Building.Workshop).given.length).toBeGreaterThan(0);
    for (let n = 0; n < 2; n++) {
      expect(worksOf(w.village, Building.Workshop).level).toBe(0);
      press(w, Btn.Interact, { x: 0, y: 0 }, Crop.Corn, sec(1));
    }
    expect(w.shell().crafts).toBe(1);
  });
});
