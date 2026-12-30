import { expect, it } from 'vitest';
import { BEAST, CROPS, Crop, sec } from '@ce/shared';
import { mealText } from '../src/meal.ts';

const [corn, chili, pumpkin] = CROPS;
const HURT = { beastHp: 100, haste: 0, content: true };

it('junto a la boca dice qué hará cada cultivo', () => {
  expect(mealText(Crop.Corn, 40, HURT)).toBe(`Dar maíz: +${corn.food} de comida`);
  const seconds = chili.effect!.haste! / sec(1);
  expect(mealText(Crop.Chili, 40, HURT)).toBe(`Dar chile: +${chili.food} de comida, corre ${seconds} s más`);
  const { heal } = pumpkin.effect!;
  expect(mealText(Crop.Pumpkin, 40, HURT)).toBe(`Dar calabaza: +${pumpkin.food} de comida, +${heal} de vida`);
});

it('no promete lo que no va a pasar', () => {
  expect(mealText(Crop.Corn, BEAST.foodMax - 2, HURT)).toBe('Dar maíz: +2 de comida');
  expect(mealText(Crop.Chili, 40, { ...HURT, haste: BEAST.hasteMax - sec(1) })).toContain('corre 1 s más');
  expect(mealText(Crop.Chili, 40, { ...HURT, haste: BEAST.hasteMax })).toContain('ya no puede correr más tiempo');
  expect(mealText(Crop.Pumpkin, 40, { ...HURT, beastHp: BEAST.hp - 1 })).toContain('+1 de vida');
  expect(mealText(Crop.Pumpkin, 40, { ...HURT, beastHp: BEAST.hp })).toContain('no está herida');
});

it('avisa del cultivo con el que se pondrá contenta', () => {
  const sad = { ...HURT, content: false };
  const told = (food: number, how = sad): boolean => mealText(Crop.Corn, food, how).endsWith(', la pone contenta');
  expect(told(BEAST.content - corn.food + 1)).toBe(true);
  expect(told(BEAST.content - corn.food)).toBe(false);
  expect(told(BEAST.content - corn.food + 1, HURT)).toBe(false);
});
