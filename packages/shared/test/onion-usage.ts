import { Btn, DT, Deed, ENEMIES, Ev, Stage, type PlayerInput, type World } from '../src/index.ts';

/** What the onion changes: who waters, and what the bosses cry. */
export interface OnionUsage {
  /** Plots watered by somebody, and by the beast. */
  byHand: number;
  byBeast: number;
  /** Seconds that there was a boss that can be hit, of them, those that it cried, and the longest without stopping. */
  faced: number;
  cried: number;
  longest: number;
}

export function watchOnion(w: World): { usage: OnionUsage; look: () => void } {
  const usage: OnionUsage = { byHand: 0, byBeast: 0, faced: 0, cried: 0, longest: 0 };
  const apply = w.applyInput.bind(w);
  w.applyInput = (id: number, input: PlayerInput) => {
    const before = input.buttons & Btn.Interact ? w.plots.map(({ stage }) => stage) : [];
    const seen = w.events.length;
    apply(id, input);
    let wept = 0;
    for (let i = seen; i < w.events.length; i++) if (w.events[i].type === Ev.Weep) wept++;
    usage.byBeast += wept;
    if (w.players.get(id)?.deed === Deed.Water)
      usage.byHand += before.filter((stage, i) => stage === Stage.Dry && w.plots[i].stage === Stage.Growing).length;
  };
  let run = 0;
  return {
    usage,
    look: () => {
      const boss = w.targets().find((e) => ENEMIES[e.kind].family === 'boss');
      run = boss && boss.crying > 0 ? run + DT : 0;
      if (boss) usage.faced += DT;
      if (run > 0) usage.cried += DT;
      usage.longest = Math.max(usage.longest, run);
    },
  };
}
