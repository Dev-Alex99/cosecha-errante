import {
  Nest,
  type BiomeId,
  type BoonId,
  type Enemy,
  type Player,
  type PlayerInput,
  type UpgradeId,
  type World,
} from '../src/index.ts';
import { choose, chooseBoon, chooseRoad } from './larder.ts';
import { seeded } from './random.ts';
import type { Policy } from './strategies.ts';
import { SKILL, Strategist } from './strategist.ts';

/** A team that shares the plots out, takes turns to feed the beast and follows one policy. */
export class Team {
  private readonly members = new Map<number, Strategist>();
  readonly policy: Policy;
  private readonly seed: number;
  /** Tick at which each enemy was first there. */
  private readonly seen = new Map<number, number>();
  private noticed: Enemy[] = [];
  private tick = -1;

  private readonly gunners: number | null;

  constructor(policy: Policy, seed: number, gunners: number | null = null) {
    this.gunners = gunners;
    this.policy = policy;
    this.seed = seed;
  }

  input(w: World, p: Player, seq: number): PlayerInput {
    let bot = this.members.get(p.id);
    if (!bot) this.members.set(p.id, (bot = new Strategist(this.policy, seeded(this.seed * 31 + p.id * 977 + 5))));
    if (w.tick !== this.tick) this.notice(w);
    return bot.input(w, p, seq, this.noticed);
  }

  upgrade(w: World, p: Player): UpgradeId | null {
    const { policy, gunners } = this;
    return choose(w, gunners === null ? policy : { ...policy, upgrades: p.id < gunners ? 'weapon' : 'farm' }, p);
  }

  /** They talk: all of them say the same one. */
  boon(w: World): BoonId {
    return chooseBoon(w, this.policy);
  }

  road(w: World, roads: readonly BiomeId[]): BiomeId {
    return chooseRoad(w, roads, this.policy);
  }

  /** All of them take the same time to notice an enemy, so it is worked out once for the team. */
  private notice(w: World): void {
    this.tick = w.tick;
    for (const { id } of w.enemies) if (!this.seen.has(id)) this.seen.set(id, w.tick);
    this.noticed = w.enemies.filter(({ id, kind }) => kind !== Nest.Nest && w.tick - this.seen.get(id)! >= SKILL.react);
  }
}
