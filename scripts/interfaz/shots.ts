import type { Shot, Take } from '../interfaz.ts';
import { CROPS, DRAWN, EnemyKind, Phase, Stage } from '../../packages/shared/src/index.ts';
import { offerUpgrade } from '../../packages/shared/src/systems/sap.ts';
import { SCENARIOS } from '../../packages/shared/src/scenarios.ts';

const B = 'bioma=bosque';
/** What the page waits for from the disk does not go with the clock of the bench. */
async function until(t: Take, ready: string): Promise<void> {
  for (let i = 0; i < 400 && !(await t.page.evaluate(ready)); i++) await new Promise((done) => setTimeout(done, 25));
}
/** Walks there with the keys, as whoever plays. */
async function go(t: Take, x: number, y: number): Promise<void> {
  const down = new Set<'KeyA' | 'KeyD' | 'KeyW' | 'KeyS'>();
  for (let i = 0; i < 200; i++) {
    const { mover } = t.server.world.players.get(0)!;
    const [dx, dy] = [x - mover.x, y - mover.y];
    if (Math.hypot(dx, dy) < 9) break;
    for (const [key, on] of [
      ['KeyD', dx > 5],
      ['KeyA', dx < -5],
      ['KeyS', dy > 5],
      ['KeyW', dy < -5],
    ] as const) {
      if (on === down.has(key)) continue;
      if (on) {
        await t.page.keyboard.down(key);
        down.add(key);
      } else {
        await t.page.keyboard.up(key);
        down.delete(key);
      }
    }
    await t.wait(1000 / 30);
  }
  for (const key of down) await t.page.keyboard.up(key);
  await t.wait(100);
}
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
    [`${e}-cartel`]: {
      query: `${B}&estilo=${e}`,
      scenario: SCENARIOS.anochecer,
      run: async (t) => {
        const w = t.server.world;
        while (!w.night) await t.wait(100);
        await t.sheet(`${e}-cartel-tira`, 12, 160, 3, { width: 640, height: 360 });
        await t.shot(`${e}-cartel`);
      },
    },
    [`${e}-mejoras`]: {
      query: `${B}&estilo=${e}`,
      scenario: SCENARIOS.savia,
      run: async (t) => {
        t.server.world.sap = 2;
        offerUpgrade(t.server.world, t.server.world.players.get(0)!);
        await t.wait(4500);
        await t.page.keyboard.press('KeyQ');
        await t.sheet(`${e}-mejoras-tira`, 6, 150, 3, { width: 640, height: 360 });
        await t.wait(1200);
        await t.shot(`${e}-mejoras`);
      },
    },
    [`${e}-final`]: {
      query: `bioma=bosque,volcan,hielo&estilo=${e}`,
      scenario: { seed: 7, players: 3, setUp: (w) => w.setRoute(DRAWN) },
      run: async (t) => {
        t.pilot();
        const w = t.server.world;
        for (let i = 0; i < 9000 && w.phase === Phase.Playing; i++) await t.s.advance(100, 100);
        console.log('fase', w.phase, 'día', w.day);
        await t.sheet(`${e}-final-tira`, 9, 500, 3, { width: 640, height: 360 });
        await t.wait(2000);
        await t.shot(`${e}-final`);
      },
    },
    [`${e}-escena-tira`]: {
      query: `bioma=bosque,volcan,hielo&primero=40&estilo=${e}&escena`,
      run: async (t) => {
        await t.wait(600);
        await t.page.keyboard.press('Enter');
        await t.wait(1);
        await until(t, "document.body.dataset.scene === 'on'");
        t.s.paint = 'all';
        await t.sheet(`${e}-escena-tira-1`, 18, 1000, 3, { width: 640, height: 360 });
        await t.sheet(`${e}-escena-tira-2`, 18, 1000, 3, { width: 640, height: 360 });
      },
    },
    [`${e}-escena-video`]: {
      query: `bioma=bosque,volcan,hielo&primero=40&estilo=${e}&escena`,
      run: async (t) => {
        await t.wait(300);
        t.s.paint = 'all';
        t.roll(`${e}-escena`);
        await t.wait(1500);
        await t.page.keyboard.press('Enter');
        await until(t, "document.body.dataset.scene === 'on'");
        await t.wait(38000);
        await t.cut(`${e}-escena`);
      },
    },
    [`${e}-controles`]: {
      query: `${B}&estilo=${e}`,
      run: async (t) => {
        await t.wait(3500);
        await t.click('#openKeys');
        await t.wait(400);
        await t.shot(`${e}-controles`);
      },
    },
    [`${e}-entrar`]: {
      query: `${B}&estilo=${e}`,
      run: async (t) => {
        await t.wait(1200);
        t.roll(`${e}-entrar`);
        await t.wait(3000);
        await t.page.hover('#create');
        await t.wait(700);
        await t.page.hover('#solo');
        await t.wait(700);
        await t.click('#solo');
        await t.wait(3300);
        await t.click('#go');
        await t.wait(7000);
        await t.cut(`${e}-entrar`);
      },
    },
    [`${e}-guia`]: {
      query: `${B}&estilo=${e}&guia=comer,plantar,regar,esperar,elegir`,
      scenario: {
        seed: 7,
        players: 1,
        setUp: (w) => {
          w.start();
          w.enemies = [];
          w.food = 46;
          Object.assign(w.players.get(0)!.mover, { x: 150, y: 34 });
        },
      },
      run: async (t) => {
        const w = t.server.world;
        const plot = w.plots[10];
        await t.wait(1200);
        t.roll(`${e}-guia`);
        await t.wait(2200);
        await t.shot(`${e}-guia-1`);
        await go(t, 246, 6);
        await t.page.keyboard.press('KeyE');
        await t.wait(1900);
        await go(t, 104, 88);
        await t.page.keyboard.press('KeyE');
        await t.wait(1100);
        await t.page.keyboard.press('KeyE');
        await t.wait(1300);
        // The time that it takes to grow is not filmed.
        const grown = w.plots.find((one) => one.stage === Stage.Growing) ?? plot;
        Object.assign(grown, { t: CROPS[grown.crop as 0].grow - 2 });
        await t.wait(2300);
        await t.shot(`${e}-guia-2`);
        Object.assign(grown, { t: CROPS[grown.crop as 0].ripe - 2 });
        await t.wait(1900);
        await t.page.keyboard.press('KeyE');
        await t.wait(1200);
        w.night = true;
        w.clock = 0;
        w.enemies = [];
        w.spawnEnemy(EnemyKind.Tick, 196, 122, true);
        w.spawnEnemy(EnemyKind.Tick, 214, 96, true);
        await t.wait(1400);
        await t.shot(`${e}-guia-3`);
        await t.wait(500);
        const [near] = w.enemies.toSorted((a, b) => a.x - b.x);
        await t.s.play({ do: 'aim', x: near.x, y: near.y });
        await t.wait(100);
        await t.s.play({ do: 'use', crop: 1 });
        await t.wait(1800);
        await t.cut(`${e}-guia`);
      },
    },
  } satisfies Record<string, Shot>);
