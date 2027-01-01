import { expect, it, onTestFinished } from 'vitest';
import {
  BEAST,
  CROPS,
  Crop,
  Leg,
  Stage,
  Upgrade,
  computeStats,
  foodOf,
  sec,
  type CropKind,
  type PlotView,
} from '@ce/shared';
import { nameWith, unname } from '../src/input.ts';
import { isLost, mealText } from '../src/meal.ts';

const [corn, chili, pumpkin, onion] = CROPS;
const BASE = computeStats([]);
const LESS = Math.round((1 - BEAST.tearfulHunger) * 100);
/** Something in one of its plots, and the other one empty. */
const plotsWith = (stage: number, frozen = false): PlotView[] => {
  const empty = { progress: 0, patient: false, wild: false, compost: false, waits: false, crop: Crop.Corn };
  return [
    { ...empty, stage: Stage.Empty, frozen: false },
    { ...empty, stage, frozen },
  ];
};
const HURT = {
  beastHp: 100,
  haste: 0,
  tearful: 0,
  content: true,
  leg: Leg.Road as Leg,
  plots: plotsWith(Stage.Dry),
};

it('junto a la boca dice qué hará cada cultivo', () => {
  expect(mealText(Crop.Corn, 40, HURT, BASE)).toBe(`Dar maíz: +${corn.food} de comida`);
  const seconds = chili.effect!.haste! / sec(1);
  expect(mealText(Crop.Chili, 40, HURT, BASE)).toBe(`Dar chile: +${chili.food} de comida, corre ${seconds} s más`);
  const calm = onion.effect!.weeps!.lasts / sec(1);
  expect(mealText(Crop.Onion, 40, HURT, BASE)).toBe(
    `Dar cebolla: +${onion.food} de comida, riega, ${calm}\u00a0s con un ${LESS}% menos de hambre`,
  );
  // Between two thumbs there is less room.
  const thumbs = () => null;
  onTestFinished(() => unname(thumbs));
  nameWith(thumbs, true);
  expect(mealText(Crop.Onion, 40, HURT, BASE)).toBe(
    `Dar cebolla: +${onion.food} de comida, riega, ${calm}\u00a0s con menos hambre`,
  );
  const { heal } = pumpkin.effect!;
  expect(mealText(Crop.Pumpkin, 40, HURT, BASE)).toBe(`Dar calabaza: +${pumpkin.food} de comida, +${heal} de vida`);
});

it('no promete lo que no va a pasar', () => {
  expect(mealText(Crop.Corn, BEAST.foodMax - 2, HURT, BASE)).toBe('Dar maíz: +2 de comida');
  expect(mealText(Crop.Chili, 40, { ...HURT, haste: BEAST.hasteMax - sec(1) }, BASE)).toContain('corre 1 s más');
  expect(mealText(Crop.Chili, 40, { ...HURT, haste: BEAST.hasteMax }, BASE)).toContain('ya no puede correr más tiempo');
  expect(mealText(Crop.Chili, 40, { ...HURT, leg: Leg.Pass }, BASE)).toContain('ya no hace falta que corra');
  expect(mealText(Crop.Pumpkin, 40, { ...HURT, leg: Leg.Pass }, BASE)).not.toContain('corra');
  expect(mealText(Crop.Onion, 40, { ...HURT, tearful: BEAST.tearfulMax - sec(2) }, BASE)).toContain(
    `2\u00a0s con un ${LESS}% menos de hambre`,
  );
  expect(mealText(Crop.Onion, 40, { ...HURT, tearful: BEAST.tearfulMax }, BASE)).toContain('ya no puede llorar más');
  // It says what the tears would find: nothing to water, nothing that grows, or nothing but ice.
  const rain = (stage: number, frozen = false): string =>
    mealText(Crop.Onion, 40, { ...HURT, plots: plotsWith(stage, frozen) }, BASE).split(', ')[1];
  expect(rain(Stage.Growing)).toBe('hace crecer');
  for (const nothing of [rain(Stage.Ripe), rain(Stage.Restless), rain(Stage.Dry, true), rain(Stage.Growing, true)])
    expect(nothing).toMatch(/^4\u00a0s con/);
  expect(mealText(Crop.Pumpkin, 40, { ...HURT, beastHp: BEAST.hp - 1 }, BASE)).toContain('+1 de vida');
  expect(mealText(Crop.Pumpkin, 40, { ...HURT, beastHp: BEAST.hp }, BASE)).toContain('no está herida');
});

it('a quien da raciones generosas le dice lo que alimentan las suyas', () => {
  const mine = computeStats([Upgrade.BigRation]);
  expect(mealText(Crop.Corn, 40, HURT, mine)).toBe('Dar maíz: +6,5 de comida');
  expect(mealText(Crop.Pumpkin, 40, HURT, mine)).toContain('Dar calabaza: +19,5 de comida, ');
  // The beast is almost full.
  expect(mealText(Crop.Corn, BEAST.foodMax - 2, HURT, mine)).toBe('Dar maíz: +2 de comida');
});

it('avisa del cultivo con el que se pondrá contenta', () => {
  const sad = { ...HURT, content: false };
  const told = (food: number, how = sad, stats = BASE): boolean =>
    mealText(Crop.Corn, food, how, stats).endsWith(', la pone contenta');
  expect(told(BEAST.content - corn.food + 1)).toBe(true);
  expect(told(BEAST.content - corn.food)).toBe(false);
  expect(told(BEAST.content - corn.food + 1, HURT)).toBe(false);
  // With what feeds more, before.
  expect(told(BEAST.content - corn.food, sad, computeStats([Upgrade.BigRation]))).toBe(true);
});

it('lo que no cabe en la bestia se pierde, salvo que le haga algo más', () => {
  const WHOLE = { ...HURT, beastHp: BEAST.hp as number };
  const lost = (crop: CropKind, food: number, how = WHOLE, stats = BASE): boolean => isLost(crop, food, how, stats);
  expect(lost(Crop.Corn, BEAST.foodMax - corn.food / 2)).toBe(false);
  expect(lost(Crop.Corn, BEAST.foodMax - corn.food / 2 + 0.1)).toBe(true);
  // Bigger rations are lost sooner.
  expect(lost(Crop.Corn, BEAST.foodMax - corn.food / 2, WHOLE, computeStats([Upgrade.BigRation]))).toBe(true);
  // A chilli makes it run, a pumpkin heals it, and what an onion makes it cry waters the plants.
  const full = BEAST.foodMax - 1;
  expect(lost(Crop.Chili, full)).toBe(false);
  expect(lost(Crop.Chili, full, { ...WHOLE, haste: BEAST.hasteMax })).toBe(true);
  expect(lost(Crop.Chili, full, { ...WHOLE, leg: Leg.Pass })).toBe(true);
  expect(lost(Crop.Pumpkin, full, HURT)).toBe(false);
  expect(lost(Crop.Pumpkin, full)).toBe(true);
  // That is to say, if there is something to water or to grow, or if it does not cry yet for as long as it can.
  const cried = { ...WHOLE, tearful: BEAST.tearfulMax - 1 };
  const nothing = plotsWith(Stage.Ripe);
  expect(lost(Crop.Onion, full)).toBe(false);
  expect(lost(Crop.Onion, full, cried)).toBe(false);
  expect(lost(Crop.Onion, full, { ...cried, plots: plotsWith(Stage.Growing) })).toBe(false);
  expect(lost(Crop.Onion, full, { ...WHOLE, plots: nothing })).toBe(false);
  expect(lost(Crop.Onion, full, { ...cried, plots: nothing })).toBe(true);
  expect(lost(Crop.Onion, 40, { ...cried, plots: nothing })).toBe(false);
});

it('a quien sazona le dice lo que hacen los suyos, y lo que solo alimenta o la hace llorar sigue igual', () => {
  const mine = computeStats([Upgrade.Seasoning]);
  expect(mealText(Crop.Chili, 40, HURT, mine)).toContain(`corre ${(chili.effect!.haste! * mine.spice) / sec(1)} s más`);
  expect(mealText(Crop.Pumpkin, 40, HURT, mine)).toContain(`+${pumpkin.effect!.heal! * mine.spice} de vida`);
  for (const crop of [Crop.Corn, Crop.Onion])
    expect(mealText(crop, 40, HURT, mine)).toBe(mealText(crop, 40, HURT, BASE));
  // And it never promises more than what fits.
  const almost = { ...HURT, beastHp: BEAST.hp - 5, haste: BEAST.hasteMax - sec(4) };
  expect(mealText(Crop.Chili, 40, almost, mine)).toContain('corre 4 s más');
  expect(mealText(Crop.Pumpkin, 40, almost, mine)).toContain('+5 de vida');
  // What feeds less is lost a bit later.
  const edge = BEAST.foodMax - foodOf(Crop.Pumpkin, mine) / 2;
  const whole = { ...HURT, beastHp: BEAST.hp as number };
  expect([BASE, mine].map((stats) => isLost(Crop.Pumpkin, edge, whole, stats))).toEqual([true, false]);
});
