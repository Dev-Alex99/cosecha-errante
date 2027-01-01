import { beforeEach, describe, expect, it } from 'vitest';
import {
  BIOMES,
  Biome,
  Boss,
  Building,
  Crop,
  Leg,
  RUINS,
  STRETCHES,
  USUAL_SEEDS,
  type BiomeId,
  type BossKind,
  type Seeds,
} from '@ce/shared';
import { PACKS } from '../src/art/drawing.ts';
import {
  CLOSE,
  CODE_NAMES,
  Coming,
  OF_EACH_BOSS,
  OF_THE_END,
  OF_THE_ROAD,
  OF_THE_SCENE,
  WITH_MENU,
  type Things,
} from '../src/coming.ts';

let asked: Things[], coming: Coming;
beforeEach(() => {
  asked = [];
  coming = new Coming((things) => asked.push(things));
});
const at = (
  leg: Leg,
  progress = 0,
  boss: BossKind | null = Boss.NestQueen,
  isLast = false,
  seeds: Seeds = USUAL_SEEDS,
): Things | undefined => {
  const before = asked.length;
  coming.step({ leg, progress }, boss, isLast, seeds);
  return asked.length > before ? asked.at(-1) : undefined;
};
const { NestQueen, EmberColossus, LastQueen } = Boss;

describe('lo que se pide según por dónde va la bestia', () => {
  it('lejos del paso, solo lo de cualquier día y cualquier noche', () => {
    expect(at(Leg.Road)).toEqual(OF_THE_ROAD);
    expect(at(Leg.Road, CLOSE - 0.01)).toBeUndefined();
  });

  it('lo de un cultivo que no todos llevan, solo quien lo lleva, y antes que nada: se planta al empezar', () => {
    const seeds: Seeds = [Crop.Corn, Crop.Chili, Crop.Onion];
    expect(at(Leg.Road, 0, NestQueen, false, seeds)!.drawings).toEqual(['onion', ...OF_THE_ROAD.drawings]);
    expect(at(Leg.Road, 0, NestQueen, false, seeds)).toBeUndefined();
    expect(at(Leg.Village, 1, NestQueen, false, seeds)!.drawings).toContain('onion');
  });

  it('lo que faltaba se vuelve a pedir, una sola vez, cuando alguien lo necesita otra vez', () => {
    at(Leg.Road);
    coming.again();
    expect(at(Leg.Road)).toEqual(OF_THE_ROAD);
    expect(at(Leg.Road)).toBeUndefined();
  });

  it('cerca, después de eso, el paso y su jefe, y nada de los demás jefes ni del pueblo', () => {
    expect(at(Leg.Road, CLOSE)).toEqual({
      code: [...OF_THE_ROAD.code, 'pass', 'boss', 'queen', 'fury', ...OF_THE_END.code],
      drawings: [...OF_THE_ROAD.drawings, 'pass', 'boss', 'turns', 'freed', ...OF_THE_SCENE],
    });
    expect(at(Leg.Road, CLOSE, EmberColossus)!.drawings.slice(-5, -2)).toEqual(['pass', 'ember', 'molten']);
  });

  it.each([Leg.Pass, Leg.LastNight])(
    'en el paso (%i), primero lo que ya se ve, por si alguien acaba de entrar',
    (leg) => {
      const { code, drawings } = at(leg, 1, EmberColossus)!;
      expect(code.slice(0, 3)).toEqual(['pass', 'boss', 'ember']);
      expect(drawings.slice(0, 3)).toEqual(['pass', 'ember', 'molten']);
      expect([code.at(-3), code.at(-2), drawings.at(-3)]).toEqual(['village', 'vigil', 'village']);
    },
  );

  it('en la última etapa, del pueblo solo los dibujos, si hay algo levantado que enseñar al acabar', () => {
    const { code, drawings } = at(Leg.Pass, 1, NestQueen, true)!;
    expect([...code, ...drawings]).not.toContain('village');
    expect(code).not.toContain('vigil');

    const run = { biome: Biome.Forest, stretch: STRETCHES - 1, seeds: USUAL_SEEDS };
    const granary = (level: number) => ({
      ...RUINS,
      works: { [Building.Granary]: { level, given: [], relic: false } },
    });
    const follow = (leg: Leg, progress: number, level: number, stretch = run.stretch) => {
      coming.follow({ leg, progress }, { ...run, stretch, village: granary(level) }, false);
      return asked.at(-1)!;
    };
    for (const [leg, progress] of [
      [Leg.Road, CLOSE],
      [Leg.Pass, 1],
    ] as const) {
      // Something has been handed over, and nothing stands.
      expect(follow(leg, progress, 0).drawings).not.toContain('village');
      const last = follow(leg, progress, 1);
      expect(last.drawings.slice(-3)).toEqual(['village', ...OF_THE_SCENE]);
      expect(last.code).not.toContain('village');
    }
    expect(follow(Leg.Road, CLOSE, 1, 0).drawings).not.toContain('village');
  });

  it('en la última etapa, también lo de la Reina que vuelve, después de lo de su jefe', () => {
    const hers = OF_EACH_BOSS[LastQueen];
    for (const boss of [NestQueen, EmberColossus, null]) {
      expect(at(Leg.Road, 0, boss, true)).toEqual(OF_THE_ROAD);
      const { code, drawings } = at(Leg.Road, CLOSE, boss, true)!;
      expect(code).toEqual(expect.arrayContaining([...hers.code]));
      expect(drawings.slice(-hers.drawings.length - 2)).toEqual([...hers.drawings, ...OF_THE_SCENE]);
      // Whoever comes in when the light has gone out finds the same. The one of the forest does not come there.
      expect(at(Leg.Return, 0, boss, true)!.drawings).toEqual(expect.arrayContaining([...hers.drawings]));
      expect(drawings.includes('boss')).toBe(false);
    }
  });

  it.each([Leg.Descent, Leg.Village])('camino del pueblo o en él (%i), primero lo suyo', (leg) => {
    const { code, drawings } = at(leg)!;
    expect([code[0], drawings[0]]).toEqual(['village', 'village']);
    expect(code).toEqual(expect.arrayContaining([...OF_THE_ROAD.code]));
  });

  it('lo que cuenta cómo acaba el viaje, después de todo lo demás y nunca antes de la primera noche', () => {
    for (const [leg, progress] of [
      [Leg.Road, CLOSE],
      [Leg.Pass, 1],
      [Leg.Village, 1],
    ] as const) {
      const { code, drawings } = at(leg, progress)!;
      expect([code.at(-1), ...drawings.slice(-2)]).toEqual(['epilogue', ...OF_THE_SCENE]);
    }
    for (const all of [OF_THE_ROAD.code, OF_THE_ROAD.drawings])
      for (const name of ['epilogue', ...OF_THE_SCENE]) expect(all).not.toContain(name);
  });

  it('donde no espera nadie, el paso y nada más', () => {
    expect(at(Leg.Road, CLOSE, null)!.drawings).toEqual([...OF_THE_ROAD.drawings, 'pass', ...OF_THE_SCENE]);
  });

  it('cada cosa se dice una vez, y otra vez si cambia el jefe', () => {
    for (let i = 0; i < 3; i++) at(Leg.Road, i / 10);
    at(Leg.Road, 0, EmberColossus);
    at(Leg.Road, 0, EmberColossus, true);
    expect(asked).toHaveLength(3);
  });
});

/** All that a whole journey asks for, through those biomes. */
function journey(...route: (BiomeId | null)[]): Set<string> {
  route.forEach((biome, i) => {
    // It has not got to the end yet.
    if (biome === null) return;
    const { boss } = BIOMES[biome],
      isLast = i === route.length - 1;
    for (const progress of [0, CLOSE]) at(Leg.Road, progress, boss, isLast);
    for (const leg of [Leg.Pass, Leg.LastNight]) at(leg, 1, boss, isLast);
    if (!isLast) for (const leg of [Leg.Descent, Leg.Village]) at(leg);
  });
  // Once the workshop stands.
  coming.step({ leg: Leg.Road, progress: 0 }, null, false, USUAL_SEEDS, true);
  return new Set(asked.flatMap(({ code, drawings }) => [...code, ...drawings.map((name) => `${name} (dibujos)`)]));
}

it('en una travesía por todos los biomas, y con cada cultivo, se pide todo lo que hay', () => {
  const all = [...CODE_NAMES, ...PACKS.slice(1).map((name) => `${name} (dibujos)`)];
  at(Leg.Road, 0, NestQueen, false, [Crop.Corn, Crop.Chili, Crop.Onion]);
  // Nobody plays without these two: main.ts waits for them.
  const waited = ['play', 'solo'];
  // Nobody has it here: main.ts asks for it when there is one.
  waited.push('gamepad');
  // And this one is of the scene that opens the game, which is told out of it.
  waited.push('entrance');
  expect(new Set([...journey(...Object.values(Biome)), ...waited])).toEqual(new Set(all));
});

it('en el bosque no se pide nada de los otros jefes', () => {
  const { [NestQueen]: queen, ...others } = OF_EACH_BOSS;
  const here = journey(Biome.Forest, null);
  for (const { code, drawings } of Object.values(others))
    for (const name of [
      ...code.filter((one) => !queen.code.includes(one)),
      ...drawings.map((one) => `${one} (dibujos)`),
    ])
      expect(here).not.toContain(name);
});

it('lo que hace el taller solo se pide si está en pie, y en cuanto lo está', () => {
  const { drawings } = at(Leg.Village)!;
  expect(drawings).not.toContain('crafts');
  coming.step({ leg: Leg.Village, progress: 0 }, NestQueen, false, USUAL_SEEDS, true);
  expect(asked.at(-1)!.drawings).toEqual([...drawings, 'crafts']);
});

it('lo que llega con el menú también se pide al jugar, por si no llegó', () => {
  expect(OF_THE_ROAD.code).toEqual(expect.arrayContaining([...WITH_MENU]));
});
