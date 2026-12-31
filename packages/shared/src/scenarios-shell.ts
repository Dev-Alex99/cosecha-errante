import { DAY_TICKS, NIGHT_TICKS, PLOTS, SAP, Stage, sec } from './config.ts';
import { Boon, EnemyKind } from './content/index.ts';
import { fallNight, fillStore, place, plantAll, startWithBeds, surround, type Scenario } from './scenario-parts.ts';
import { gainSap } from './systems/sap.ts';

const { Tick, Wasp, Locust } = EnemyKind;

/** Those of `SCENARIOS` about what the team gets for the shell when it outlives a night. */
export const OF_SHELL = {
  /** A night that ends half a second later: whoever plays, alone, chooses something for the shell. There is work to do. */
  eleccion: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      w.start();
      fallNight(w, 1, NIGHT_TICKS - sec(0.5));
      plantAll(w, false);
      fillStore(w);
    },
  },

  /**
   * Four people choose: two have asked for different things, and one says nothing. There is also a
   * bigger store already, and sap for each one to choose something of their own.
   */
  'eleccion-4': {
    seed: 7,
    players: 4,
    setUp: (w) => {
      w.boons = [Boon.DeepBarn];
      startWithBeds(w);
      plantAll(w, false);
      fillStore(w);
      w.enemies = [];
      w.choice = [Boon.ExtraBed, Boon.DeepBarn, Boon.Compost];
      for (let i = 0; i < SAP.opens[0]; i++) gainSap(w);
      w.players.get(1)!.vote = Boon.Compost;
      w.players.get(2)!.vote = Boon.DeepBarn;
      place(w, 0, 60, 20);
      place(w, 1, -60, -20);
      place(w, 2, 30, 70);
      place(w, 3, -70, 40);
    },
  },

  /**
   * The shell with all that a team can get for it. Night falls in 6 seconds: until then there is something to plant with
   * compost and three plants in a row to water, and then come parasites, past the lanterns.
   */
  caparazon: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      const { ExtraBed, DeepBarn, LiveLanterns, StrongRoots, Compost, Well } = Boon;
      w.boons = [ExtraBed, DeepBarn, LiveLanterns, StrongRoots, Compost, Well, DeepBarn, DeepBarn];
      startWithBeds(w);
      w.clock = DAY_TICKS - sec(6);
      w.enemies = [];
      plantAll(w, false);
      const { Dry, Growing, Empty } = Stage;
      for (const [plot, stage, compost] of [
        [0, Dry, false],
        [1, Dry, true],
        [2, Dry, true],
        [3, Growing, true],
        [9, Empty, false],
      ] as const)
        Object.assign(w.plots[plot], { stage, compost });
      w.compost = 1;
      w.stock.splice(0, w.stock.length, 6, 5, 4);
      surround(w, 9, 0.62, 0.8, [Tick, Wasp, Locust]);
      place(w, 0, PLOTS[1].x, PLOTS[1].y + 14);
    },
  },
} as const satisfies Record<string, Scenario>;
