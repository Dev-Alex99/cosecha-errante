import { expect, it } from 'vitest';
import { BEAST, CROPS, Crop, Leg, Upgrade, computeStats, sec } from '@ce/shared';
import { mealText } from '../src/meal.ts';

const [corn, chili, pumpkin, onion, turnip] = CROPS;
const BASE = computeStats([]);
const HURT = { beastHp: 100, haste: 0, tearful: 0, bristling: 0, content: true, leg: Leg.Road as Leg };

it('junto a la boca dice qué hará cada cultivo', () => {
  expect(mealText(Crop.Corn, 40, HURT, BASE)).toBe(`Dar maíz: +${corn.food} de comida`);
  const seconds = chili.effect!.haste! / sec(1);
  expect(mealText(Crop.Chili, 40, HURT, BASE)).toBe(`Dar chile: +${chili.food} de comida, corre ${seconds} s más`);
  const calm = onion.effect!.weeps!.lasts / sec(1);
  expect(mealText(Crop.Onion, 40, HURT, BASE)).toBe(
    `Dar cebolla: +${onion.food} de comida, riega, ${calm}\u00a0s con la mitad de hambre`,
  );
  const sharp = turnip.effect!.bristles! / sec(1);
  expect(mealText(Crop.Turnip, 40, HURT, BASE)).toBe(
    `Dar nabo: +${turnip.food} de comida, ${sharp} s más con espinas en el corazón`,
  );
  const { heal } = pumpkin.effect!;
  expect(mealText(Crop.Pumpkin, 40, HURT, BASE)).toBe(`Dar calabaza: +${pumpkin.food} de comida, +${heal} de vida`);
});

it('no promete lo que no va a pasar', () => {
  expect(mealText(Crop.Corn, BEAST.foodMax - 2, HURT, BASE)).toBe('Dar maíz: +2 de comida');
  expect(mealText(Crop.Chili, 40, { ...HURT, haste: BEAST.hasteMax - sec(1) }, BASE)).toContain('corre 1 s más');
  expect(mealText(Crop.Chili, 40, { ...HURT, haste: BEAST.hasteMax }, BASE)).toContain('ya no puede correr más tiempo');
  expect(mealText(Crop.Chili, 40, { ...HURT, leg: Leg.Pass }, BASE)).toContain('ya no hace falta que corra');
  expect(mealText(Crop.Onion, 40, { ...HURT, tearful: BEAST.tearfulMax - sec(2) }, BASE)).toContain(
    '2\u00a0s con la mitad de hambre',
  );
  expect(mealText(Crop.Onion, 40, { ...HURT, tearful: BEAST.tearfulMax }, BASE)).toContain('ya no puede llorar más');
  expect(mealText(Crop.Turnip, 40, { ...HURT, bristling: BEAST.bristlingMax - sec(3) }, BASE)).toContain(', 3 s más');
  expect(mealText(Crop.Turnip, 40, { ...HURT, bristling: BEAST.bristlingMax }, BASE)).toContain('ya no puede tener');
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
