import type { Shot } from '../interfaz.ts';
import { SCENARIOS } from '../../packages/shared/src/scenarios.ts';

const B = 'bioma=bosque';
export const SHOTS: Record<string, Shot> = {
  'hoy-menu': {
    query: B,
    run: async (t) => {
      await t.wait(1500);
      await t.shot('hoy-menu');
    },
  },
  'hoy-noche': {
    query: 'bioma=hielo',
    scenario: SCENARIOS['noche-48'],
    run: async (t) => {
      await t.wait(1500);
      await t.shot('hoy-noche');
    },
  },
};
for (const e of ['bordado', 'savia'])
  Object.assign(SHOTS, {
    [`${e}-menu`]: {
      query: `${B}&estilo=${e}`,
      run: async (t) => {
        await t.sheet(`${e}-menu-tira`, 6, 500);
        await t.wait(2500);
        await t.shot(`${e}-menu`);
      },
    },
    [`${e}-sala`]: {
      query: `${B}&estilo=${e}`,
      run: async (t) => {
        await t.wait(2500);
        await t.click('#create');
        await t.s.enterRoom({ seed: 7, players: 3, setUp: () => {} });
        await t.wait(2500);
        await t.shot(`${e}-sala`);
      },
    },
    [`${e}-noche`]: {
      query: `bioma=hielo&estilo=${e}`,
      scenario: SCENARIOS['noche-48'],
      run: async (t) => {
        await t.wait(2500);
        await t.shot(`${e}-noche`);
      },
    },
    [`${e}-movil`]: {
      query: `bioma=hielo&estilo=${e}`,
      size: { width: 844, height: 390 },
      scenario: SCENARIOS['noche-48'],
      run: async (t) => {
        await t.wait(2500);
        await t.shot(`${e}-movil`);
      },
    },
    [`${e}-dia`]: {
      query: `${B}&estilo=${e}`,
      scenario: SCENARIOS.granja,
      run: async (t) => {
        await t.wait(2500);
        await t.shot(`${e}-dia`);
      },
    },
  } satisfies Record<string, Shot>);
