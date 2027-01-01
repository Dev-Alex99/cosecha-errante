import type { Sprite } from 'pixi.js';
import {
  ENEMIES,
  Phase,
  computeShell,
  type CropKind,
  type EnemyKind,
  type RunState,
  type ShellStats,
  type Snapshot,
} from '@ce/shared';
import type { Change } from '../changes.ts';
import type { Sown } from '../seed-choice.ts';
import type { Weeping } from './weeping.ts';
import { aimOf } from '../entities/aim.ts';
import { clipFor, type Act, type Spot } from '../entities/card.ts';
import { ENEMY_CARDS, addCards } from '../entities/index.ts';
import type * as CraftsPart from '../parts/crafts.ts';
import type { Reaction } from '../entities/beast.ts';
import { WAKING } from '../entities/waking.ts';
import { onlyKnownRun } from '../known.ts';
import type { Bosses } from './boss.ts';
import type { Brambles } from './brambles.ts';
import { Enemies } from './enemies.ts';
import { Farm } from './farm.ts';
import { cheerPlace, type Rect } from './framing.ts';
import type { Gear } from './gear.ts';
import type { Scene } from './layers.ts';
import type { FrameData } from './moment.ts';
import { OneShots } from './one-shots.ts';
import type { Newcomers } from './newcomers.ts';
import { Players } from './players.ts';
import type { Savour } from './savour.ts';
import type { Scenery } from './scenery.ts';
import { Shots } from './shots.ts';
import type { Herd } from './herd.ts';
import type { Honours } from './honours.ts';
import type { Meals } from './meals.ts';
import type { Songs } from './songs.ts';
import type * as GuestsPart from '../parts/guests.ts';
import type { Vigil } from './vigil.ts';
import type { Waking } from './waking.ts';
import type { Works } from './works.ts';

/** What the screen already had before there was anybody on it. */
export interface Stage {
  scene: Scene;
  scenery: Scenery;
  soils: readonly Sprite[];
  /** The part of the world that is seen. The same object every time. */
  window: Readonly<Rect>;
  beast: { react(reaction: Reaction): void; savour: Pick<Savour, 'taste'> | null };
  lanterns: { dimmed: readonly number[] };
}

/** Everything that there is only in a game: what grows, who fights, what flies and what is seen of each thing that happens. */
export class Cast {
  private readonly farm: Farm;
  private readonly players: Players;
  private readonly enemies: Enemies;
  private readonly shots: Shots;
  private readonly oneShots: OneShots;
  /** Those that lie on the floor: bodies cover them, and the night does not touch what shines in them. */
  private readonly lying: OneShots;
  /** Null until its part of the code arrives: a game starts with nothing built. */
  private works: Works | null = null;
  /** What the beds show before the beast sets off, for whoever chooses what it carries. */
  sown: Sown | null = null;
  /** The last that is known of it, for when they arrive. */
  private shell: { shell: ShellStats; start: ShellStats } | null = null;
  /** Who travels, and as whom. */
  worn: RunState['players'] = [];
  private dimmed: readonly number[] = [];
  private readonly stage: Stage;
  /** Null until its part of the code arrives: a song is heard, and its notes go up, but how far it gets is not seen. */
  songs: Songs | null = null;
  meals: Meals | null = null;
  herd: Herd | null = null;
  honours: Honours | null = null;

  constructor(stage: Stage) {
    this.stage = stage;
    const { scene, scenery, soils } = stage;
    this.farm = new Farm(scene, scenery, soils);
    this.players = new Players(scene, scenery);
    this.enemies = new Enemies(scene);
    this.shots = new Shots(scene);
    this.oneShots = new OneShots(scene);
    this.lying = new OneShots(scene, scene.layers.emit);
  }

  /** That one was already on the shell before the room opened: they do not climb on. */
  isHere(id: number): void {
    this.players.newcomers?.isHere(id);
  }
  addNewcomers(them: Newcomers): void {
    this.players.newcomers = them;
  }
  /** What is chosen and is seen from then on: on the shell and on whoever took it. */
  addWorks(works: Works): void {
    this.works = works;
    works.dimmed = this.dimmed;
    if (this.shell) works.build(this.shell.shell, false, this.shell.start);
  }
  /** Of the workshop and of the inn: what is seen on whoever has something of theirs. */
  addGear(gear: Gear): void {
    this.players.gear = gear;
    gear.wear(this.worn);
    this.honours?.crown();
  }
  addCrafts(brambles: Brambles, { cards, slowFire }: Pick<typeof CraftsPart, 'cards' | 'slowFire'>): void {
    addCards(cards);
    this.farm.brambles = this.enemies.brambles = brambles;
    this.enemies.slowFire = slowFire;
  }
  addVigil(vigil: Vigil): void {
    this.farm.vigil = vigil;
  }
  /** What only the parts that have arrived can tell: of the plants that waited or begin to, of slow fire and of who cries. */
  changesOf(a: Snapshot, b: Snapshot, me: number): Change[] {
    return [
      ...(this.farm.vigil?.leaving.from(a, b, me) ?? []),
      ...(this.enemies.slowFire?.catches(a, b) ?? []),
      ...(this.enemies.weeping?.between(a, b, this.enemies) ?? []),
    ];
  }
  addWeeping(weeping: Weeping): void {
    this.enemies.weeping = weeping;
  }
  addGuests({ Songs, Meals, Herd }: Pick<typeof GuestsPart, 'Songs' | 'Meals' | 'Herd'>): void {
    const { scene } = this.stage;
    this.songs = new Songs(scene);
    this.meals = new Meals(scene);
    this.herd = new Herd(scene, () => this.worn);
  }
  /** `say`: false if there is something else to read. */
  addHonours(part: { Honours: typeof Honours }, say: (text: string) => boolean): void {
    this.honours = new part.Honours(this.stage.scene, {
      say,
      crown: (hats, count) => this.players.gear?.crown(hats, count),
    });
  }
  addWaking(waking: Waking): void {
    this.farm.surround(waking);
  }
  addBosses(bosses: Bosses): void {
    this.enemies.bosses = bosses;
    bosses.lying = this.lying;
  }

  draw(f: FrameData | null): void {
    this.works?.draw(f);
    if (f) {
      this.farm.drawPlots(f, f.b.phase === Phase.Lobby ? this.sown?.in(f.plots) : undefined);
      this.players.draw(f);
      this.songs?.draw(f);
      this.meals?.draw(f);
      this.herd?.draw(f);
      this.honours?.draw(f);
      this.enemies.draw(f);
      this.shots.draw(f);
    }
    this.oneShots.draw();
    this.lying.draw();
  }

  /** Once it is known what part of the world is seen. */
  drawSigns(f: FrameData): void {
    this.farm.waking?.drawSigns(f, this.stage.window);
  }

  /** What there is to pick up, over the light: the night does not hide it. */
  drawPickups(f: FrameData): void {
    this.farm.drawPickups(f);
  }

  /** Where the one that ended the journey fell, if it is there. */
  fallen(): { x: number; y: number } | null {
    return this.enemies.bosses?.fallen() ?? null;
  }

  /** What is seen of something that happens there. */
  show(act: Act & { spots?: readonly Spot[] }, x: number, y: number, a: number, guess = 0): void {
    const { scene, beast: walker } = this.stage,
      { assets, fx, calm } = scene,
      { show, beast, spots, ring, flat } = act,
      clip = clipFor(act, a);
    fx.guess = guess;
    show?.(fx, x, y, a);
    fx.guess = 0;
    if (ring && !calm) this.oneShots.add(assets.clip(ring), x, y, { guess });
    if (clip) {
      const art = assets.clip(clip);
      if (!spots) (flat ? this.lying : this.oneShots).add(art, x, y, { guess });
      for (const { ahead, turn, up, after } of spots ?? []) {
        const angle = aimOf(a) + turn;
        this.oneShots.add(art, x + Math.cos(angle) * ahead, y + Math.sin(angle) * ahead, { lift: up, after, guess });
      }
    }
    if (beast) walker.react(beast);
    if (act.savours) walker.savour?.taste(a as CropKind);
  }

  /** This player got there just in time. It comes out of the ground and goes over the plant, and over them if they are behind. */
  cheer(plot: { x: number; y: number }, y: number): void {
    const at = cheerPlace(this.stage.window, plot.x, Math.min(plot.y, y)),
      feet = plot.y + 1;
    this.oneShots.add(this.stage.scene.assets.clip(WAKING.cheer), at.x, feet, { lift: feet - at.y });
  }

  /**
   * Takes away what is left of what was shown for that input: the server says that it did not happen. Without a number,
   * all that plays once: what comes next is another game.
   */
  undo(guess?: number): void {
    this.stage.scene.fx.undo(guess);
    this.oneShots.undo(guess);
    this.lying.undo(guess);
  }

  /** The drawing of a death takes the place of its enemy as it was last seen, on the same frame that takes it away. */
  showDeath(kind: EnemyKind, x: number, y: number): void {
    const { show, clip } = ENEMY_CARDS[kind].death;
    show?.(this.stage.scene.fx, x, y, kind);
    if (!clip) return;
    const { feet, lift, flip } = this.enemies.last(kind, x, y);
    const boss = ENEMIES[kind].family === 'boss';
    if (boss) this.enemies.bosses?.falls(kind, feet.x, feet.y);
    // She turns to the light, which comes from ahead.
    this.oneShots.add(this.stage.scene.assets.clip(clip), feet.x, feet.y, { flip: boss ? 1 : flip, lift });
  }

  /** That enemy has just come into the game. It must be drawn in the next frame. */
  enemyBorn(id: number): void {
    this.enemies.born(id);
  }

  /** A blow landed on an enemy of that kind, there. */
  enemyStruck(kind: EnemyKind, x: number, y: number): void {
    this.enemies.struck(kind, x, y);
  }

  /**
   * What the team has for the shell and each one for themselves. `now`: it has just been chosen, and everybody sees how it is built.
   * The village already gave some of it when the journey started.
   */
  raise(run: RunState, now: boolean): void {
    const { boons, village, players } = onlyKnownRun(run);
    this.shell = { shell: computeShell(boons, village), start: computeShell([], village) };
    this.works?.build(this.shell.shell, now, this.shell.start);
    this.worn = players;
    this.players.gear?.wear(players);
  }

  /** The lanterns that are out from now on. */
  dim(dimmed: readonly number[]): void {
    this.stage.lanterns.dimmed = this.dimmed = dimmed;
    if (this.works) this.works.dimmed = dimmed;
  }

  /** Beds that were not there open, from that one on. */
  bedsOpen(first: number): void {
    this.farm.open(first);
  }

  /** `mine`: it is whoever looks. */
  playerStruck(id: number, mine: boolean): void {
    this.players.struck(id);
    if (mine) this.stage.scene.fx.jolt(4);
  }
}
