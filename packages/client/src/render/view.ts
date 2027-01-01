import { RAMPS } from '../art/palette.ts';
import { Application, Container, type Sprite, type TextureSource, Ticker } from 'pixi.js';
import { ARENA_RX, Leg, Phase, isLastNight } from '@ce/shared';
import { buildAssets, type Assets } from '../art/atlas.ts';
import { PACKS, type PackName } from '../art/drawing.ts';
import { loadPack } from '../art/packs.ts';
import { Later } from '../download.ts';
import { NEW_LAND } from '../entities/beast.ts';
import { skyOf } from '../entities/pass.ts';
import { GOLDEN } from '../entities/sky.ts';
import { play, surround } from '../sound/audio.ts';
import { Beast } from './beast.ts';
import type { Outing } from './camera.ts';
import type * as BossPart from '../parts/boss.ts';
import type * as ChoicesPart from '../parts/choices.ts';
import type * as CraftsPart from '../parts/crafts.ts';
import type { TellLast } from '../epilogue/script.ts';
import type * as FuryPart from '../parts/fury.ts';
import type { Bosses } from './boss.ts';
import type * as LandsPart from '../parts/lands.ts';
import type * as PassPart from '../parts/pass.ts';
import type * as OnionPart from '../parts/onion.ts';
import type * as TwilightPart from '../parts/twilight.ts';
import type * as GearPart from '../parts/gear.ts';
import type * as EyePart from '../parts/eye.ts';
import type * as GuestsPart from '../parts/guests.ts';
import type * as VigilPart from '../parts/vigil.ts';
import type * as VillagePart from '../parts/village.ts';
import type * as YardPart from '../parts/yard.ts';
import type * as WakingPart from '../parts/waking.ts';
import type { Headroom } from './headroom.ts';
import type { Cast, Stage } from './cast.ts';
import type { Countries } from './countries.ts';
import type { Inn } from './village.ts';
import type { Behind } from './behind.ts';
import { Lanterns } from './lanterns.ts';
import { Descent } from './descent.ts';
import { follow, gameScale, interfaceScale, lastSeen, MENU_MIDDLE, menuCenter, menuScale } from './framing.ts';
import type { Look, Rect } from './framing.ts';
import { Fx, rnd } from './fx.ts';
import { Layers, type Scene } from './layers.ts';
import { Lights } from './lights.ts';
import { meadowGround } from './meadow.ts';
import type { FrameData } from './moment.ts';
import { Scenery } from './scenery.ts';
import { soilsOf } from './soils.ts';
import { enlarge } from '../page.ts';
import type { Hud } from '../hud.ts';
import type { Sight } from '../sight.ts';

const [FIRST, ...LATER] = PACKS;

/** The drawings without which there is no game did not arrive. */
export class MissingArt extends Error {}

/** The screen: which part of the world it shows, and in what order everything is drawn. */
export class View {
  readonly app = new Application();
  assets!: Assets;
  private scale = 3;
  /** What it would be without moving away. */
  private near = 3;
  private outing: Outing | null = null;
  /** Instead of following somebody, while a scene is told. */
  look: Look | null = null;
  /** What tells how the journey ends, once it has arrived. */
  epilogue: { tellLast: TellLast } | null = null;
  /** Another place, which is seen instead of the world. */
  private film: Container | null = null;
  private hidden = 0;
  /** What is seen, which is not where the camera is while everything shakes. The same object every time. */
  private readonly seen = { x: 0, y: 0, width: 0, height: 0 };
  /** What is seen of the night that is not played, from the village to the next land. */
  private eye: InstanceType<typeof EyePart.BigEye> | null = null;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly descent = new Descent(this.calm);
  /** Whether there was already a room, and not only the menu. */
  private waited = false;
  private readonly gazes = { x: 0, y: 0 };
  /** Where the last frame was drawn from. The same object every time. */
  readonly sight: Sight = { x: 0, y: 0, scale: 3 };
  /** Moves some pictures down from under the interface, once there is one. */
  below: Hud['below'] | null = null;
  /** Whether the largest letters are on the screen, or about to be. */
  isTitled: () => boolean = () => false;
  /** The same, as the part of the world that it is. */
  readonly window: Rect = { left: 0, top: 0, width: 0, height: 0 };
  /** Whoever plays does it with their fingers, on a screen that they hold. */
  byTouch = false;
  private shown = { width: 0, height: 0, ratio: 0, inMenu: true, byTouch: false };
  /** The part of the world on the screen. The same object every time. */
  private readonly frame = { x: -160, y: 0, width: 0, height: 0 };
  private readonly root = new Container();
  private readonly layers = new Layers();
  scene!: Scene;
  /** The biomes, which are asked for when the beast gets to each one. Null until their code arrives. */
  countries: Countries | null = null;
  scenery!: Scenery;
  beast!: Beast;
  lanterns!: Lanterns;
  soils!: readonly Sprite[];
  /** Whoever there is in a game. Null in the menu, until their code arrives. */
  cast: Cast | null = null;
  /** What there is on the shell while nobody plays. */
  private yard: InstanceType<typeof YardPart.Yard> | null = null;
  /** The drawings that the menu does not need. The game goes on without those that do not come. */
  readonly later = new Later(LATER, async (name, how) => {
    const source = this.assets.add(await loadPack(name, how));
    // To the graphics card now, and not in the first frame of a fight in which one of them is seen.
    this.app.renderer.texture.initSource(source);
    this.sources.set(name, source);
    if (name === 'crafts') this.equip();
  });
  private readonly sources = new Map<PackName, TextureSource>();
  private bosses: Bosses | null = null;
  private headroom: Headroom | null = null;
  private fury: typeof FuryPart | null = null;
  private behind: Behind | null = null;
  /** It may come before the village. */
  private inn: Inn | null = null;
  private Village: (typeof VillagePart)['Village'] | null = null;
  private crafts: typeof CraftsPart | null = null;
  private twilight: InstanceType<typeof TwilightPart.Twilight> | null = null;

  /** `drawn`: all that the menu shows has arrived, but is not on the screen yet. */
  async init(host: HTMLElement, drawn: () => void): Promise<void> {
    // Asked for at once: the pictures travel while the graphics card gets ready.
    const first = loadPack(FIRST)
      .catch(() => loadPack(FIRST, { again: true }))
      .catch((cause: unknown) => {
        throw new MissingArt('the first drawings did not load', { cause });
      });
    first.then(drawn, () => {});
    const ready = this.app.init({
      // As a list there is no fallback: Pixi's canvas renderer paints the lights wrong and reports no error.
      preference: ['webgl'],
      background: RAMPS.meadow[2],
      // They bring events, DOM and accessibility for things inside the canvas: 10 kB that nobody uses here.
      skipExtensionImports: true,
      antialias: false,
      autoDensity: true,
      autoStart: false,
      powerPreference: 'high-performance',
    });
    await Promise.all([ready, first]);
    // Pixi looks in each frame whether there are textures to let go of, which it does every some seconds.
    Ticker.system.maxFPS = 4;
    host.append(this.app.canvas);
    this.assets = buildAssets(await first);
    // Nothing until a game says what it needs, whoever asks again for what is missing.
    void this.later.want([]);
    this.build();
  }

  /** Nobody is going to need those drawings for a while. Nothing on the screen may be one of them. */
  release(name: PackName): void {
    const source = this.sources.get(name);
    if (!source) return;
    this.assets.drop(source);
    this.sources.delete(name);
    this.later.forget(name as (typeof LATER)[number]);
  }

  /** The same of those, also if they are still on their way. What somebody else has wanted since stays. */
  async letGo(names: readonly (typeof LATER)[number][]): Promise<void> {
    for (const name of names) this.release(name);
    await this.later.drop(names);
    for (const name of names) if (!this.later.isWanted(name)) this.release(name);
  }

  private build(): void {
    const { assets, layers } = this;
    const { renderer } = this.app;
    const ground = meadowGround(assets);
    this.app.stage.addChild(this.root);
    this.root.addChild(ground, layers.world);
    const lights = new Lights(assets, layers, renderer);
    this.scene = {
      assets,
      layers,
      lights,
      fx: new Fx(assets, layers.fx, lights),
      calm: this.calm,
      time: 0,
      frame: 0,
    };
    this.scene.fx.calm = this.calm;
    this.scenery = new Scenery(this.scene, ground);
    this.soils = soilsOf(this.scene);
    this.beast = new Beast(this.scene, this.scenery);
    this.lanterns = new Lanterns(this.scene);
  }

  addCast(Everybody: new (stage: Stage) => Cast): Cast {
    this.cast = new Everybody(this);
    return this.cast;
  }
  async addLands({ Lands, Outing }: typeof LandsPart): Promise<void> {
    this.outing = new Outing();
    this.countries = await Lands.open(this.scene, this.scenery, this.app.renderer);
  }
  addWorks({ Works }: typeof ChoicesPart): void {
    this.cast?.addWorks(new Works(this.scene));
  }
  addGear({ Gear }: typeof GearPart): void {
    this.cast?.addGear(new Gear(this.scene));
  }
  addCrafts(part: typeof CraftsPart): void {
    this.crafts = part;
    this.equip();
  }
  /** Once its drawings are here too. Until then the usual fire and the usual stones are seen, and not nothing at all. */
  private equip(): void {
    if (!this.crafts || !this.sources.has('crafts')) return;
    const { Brambles, Savour, ...rest } = this.crafts;
    this.beast.savour = new Savour(this.scene);
    this.cast?.addCrafts(new Brambles(this.scene), rest);
  }
  addYard({ Yard }: typeof YardPart): void {
    if (this.cast) this.yard = new Yard(this.scene, this.cast);
  }
  addWaking({ Waking }: typeof WakingPart): void {
    this.cast?.addWaking(new Waking(this.scene));
  }
  addOnion({ Weeping, outlines }: typeof OnionPart): void {
    this.assets.alsoPlain(outlines);
    this.cast?.addWeeping(new Weeping(this.scene));
  }
  addTwilight({ Twilight }: typeof TwilightPart): void {
    this.twilight = new Twilight(this.scene);
  }
  addGuests(part: typeof GuestsPart): void {
    this.cast?.addGuests(part);
    this.inn = { ...part.INN, lodgers: new part.Lodgers(this.scene, () => this.cast?.worn ?? []) };
    this.buildVillage();
  }
  addVigil({ Vigil }: typeof VigilPart): void {
    this.cast?.addVigil(new Vigil(this.scene));
  }
  /** Without it, or for whoever asks for calm, what is dark only fades away. */
  addEye({ BigEye }: typeof EyePart): void {
    if (!this.calm) this.eye = new BigEye();
  }
  addBosses({ Behind, Bosses }: typeof BossPart): void {
    this.behind = new Behind({
      sources: this.sources,
      drop: (source) => this.assets.drop(source),
      forget: (name) => this.later.forget(name),
    });
    this.bosses = new Bosses(this.scene);
    this.bosses.reign = this.headroom?.reign ?? null;
    this.cast?.addBosses(this.bosses);
    this.enrage();
  }
  addBane(headroom: Headroom): void {
    this.headroom = headroom;
    if (this.bosses) this.bosses.reign = headroom.reign;
  }
  addFury(part: typeof FuryPart): void {
    this.fury = part;
    this.enrage();
  }
  /** Any of the two may arrive first. */
  private enrage(): void {
    const { bosses, fury, scene } = this;
    if (fury) bosses?.addFury(new fury.Lane(scene.assets, scene.layers), new fury.Farewell(scene));
  }
  addPass({ Pass }: typeof PassPart): void {
    this.beast.pass = new Pass(this.scene, this.beast.mountains, this.calm);
  }
  addVillage({ Village }: typeof VillagePart): void {
    this.Village = Village;
    this.buildVillage();
  }

  /** With its inn, if that has come. Whoever is there then finds it as the group left it, and the beast goes on as it was. */
  private buildVillage(): void {
    const { beast, Village, inn } = this;
    if (!Village) return;
    const before = beast.village;
    before?.hide();
    beast.village = new Village(this.scene, beast.valley, inn);
    Object.assign(beast.village.rest, before?.rest);
  }

  /**
   * Follows the window, the zoom and the monitor it is on. It looks in every frame because not every browser says when
   * the last two change.
   */
  private fits(inMenu: boolean): boolean {
    const { shown } = this;
    return (
      shown.width === innerWidth &&
      shown.height === innerHeight &&
      shown.ratio === devicePixelRatio &&
      shown.inMenu === inMenu &&
      shown.byTouch === this.byTouch
    );
  }

  private fit(inMenu: boolean): void {
    if (this.fits(inMenu)) return;
    this.shown = { width: innerWidth, height: innerHeight, ratio: devicePixelRatio, inMenu, byTouch: this.byTouch };
    const resolution = Math.min(devicePixelRatio, 2);
    this.app.renderer.resize(innerWidth, innerHeight, resolution);
    enlarge(interfaceScale(innerWidth, innerHeight, resolution, this.byTouch));
    this.near = inMenu
      ? menuScale(innerWidth, innerHeight)
      : gameScale(innerWidth, innerHeight, resolution, this.byTouch);
  }

  /** `away`: how far the camera is, from 0 to 1. */
  private zoom(dt: number, away: number): void {
    const { outing } = this,
      near = this.descent.step(dt, this.near);
    const far = outing?.scale(innerWidth, innerHeight, Math.min(devicePixelRatio, 2)) ?? near;
    this.scale = near * (far / near) ** away;
    if (this.look) this.scale = this.look.scale;
    this.root.scale.set(this.scale);
  }

  /** From now on that is what is seen, or the world again. */
  show(film: Container | null): void {
    if (film === this.film) return;
    this.film?.removeFromParent();
    this.film = film;
    this.root.visible = film === null;
    if (film) this.app.stage.addChild(film);
  }
  /** What there is of it, once whoever shows it has put everything in its place. */
  renderFilm(): void {
    this.fit(true);
    // Whatever the land of the menu was waiting for is not in it.
    this.hide(0);
    this.app.render();
  }

  screenToWorld(x: number, y: number): { x: number; y: number } {
    const { world } = this.layers;
    return { x: (x - world.x * this.scale) / this.scale, y: (y - world.y * this.scale) / this.scale };
  }

  /** The whole beast, as in the menu, for whoever waits for the game to start. */
  private isFar(f: FrameData | null): boolean {
    return !f || f.b.phase === Phase.Lobby;
  }

  /** The game is stopped: the last frame stays on the screen, unless a change of the window has taken it away. */
  keep(f: FrameData | null): void {
    if (!this.fits(this.isFar(f))) this.render(0, f);
  }

  /** Dibuja un cuadro. Sin datos (menú) solo camina la bestia. */
  render(dt: number, f: FrameData | null): void {
    const { scene } = this,
      { lights, fx } = scene;
    scene.time += dt;
    scene.frame++;
    const isFar = this.isFar(f);
    if (scene.frame > 1 && isFar !== this.shown.inMenu && !this.look)
      this.descent.begin(this.scale, this.frame, this.waited);
    this.waited = f !== null;
    this.fit(isFar);
    const { stops, comes, isNew } = this.beast;
    const goesOn = f !== null && (this.scenery.crosses || stops || isNew);
    const away = this.outing?.step(dt, goesOn, this.seesAFall(), comes) ?? 0;
    this.zoom(dt, isFar ? 0 : away);
    const w = innerWidth / this.scale,
      h = innerHeight / this.scale;
    // Where it is going to stay is measured there, and not from where it goes by.
    const down = this.scale / this.near;
    this.moveCamera(dt, f, away > 0 ? w : w * down, away > 0 ? h : h * down, away);
    this.place(w, h);
    const { dawns, village } = this.beast;
    const sky = skyOf(f?.b ?? null, this.scenery.last, dawns) ?? village?.rest.sky ?? this.scenery.sky;
    // The last dawn but one is a false one, and it is still night.
    const dark = f?.b.night && !dawns ? 1 : (village?.rest.dark ?? 0);
    if (this.look) {
      lights.turnTo(this.look.dark);
      lights.begin(dt, this.look.dark, GOLDEN);
    } else lights.begin(dt, this.twilight?.step(dt, f, dark) ?? dark, sky);
    this.frame.width = w;
    this.frame.height = h;
    if (this.beast.village) this.beast.village.titled = this.isTitled();
    this.beast.draw(this.look?.still ? 0 : dt, f, this.seen);
    surround(f && this.scenery.ambienceAt(f.x));
    this.hide(Math.max(this.scenery.dark, this.descent.dark));
    if (this.scenery.begins) {
      // At a pass, it calls when it sets off: see StateSounds.
      if (!this.scenery.isOpening) {
        play(NEW_LAND.sound);
        if (!this.calm) this.outing?.start();
      }
    }
    if (this.beast.leaves && !this.calm) this.outing?.start(true);
    // Everybody wakes up already there, and sees it whole.
    if (this.beast.wakes) {
      play(NEW_LAND.sound);
      if (!this.calm) this.outing?.start(false, true);
    }
    // A scene has its own garden, unless it ends in this one.
    const yard = this.look && !this.look.home ? null : this.yard,
      shown = yard?.step(dt, f, this.isHidden) ?? f;
    this.lanterns.kept = yard?.lit ?? 0;
    this.lanterns.draw();
    if (f) this.behind?.step(scene.time, f);
    this.cast?.draw(shown);
    const { x, y } = this.layers.world;
    const { window } = this;
    window.left = -x;
    window.top = -y;
    window.width = w;
    window.height = h;
    if (f) this.cast?.drawSigns(f);
    this.sight.x = -x;
    this.sight.y = -y;
    this.sight.scale = this.scale;
    this.beast.village?.point(window, this.sight, this.below);
    this.eye?.step(dt, this.beast.awake);
    this.twilight?.draw(dt, f && f.b, this.scenery.cardAt(0), -x, -y, w, h);
    lights.end(-x, -y, w, h);
    // After the light, so that the night does not hide what there is to pick up.
    if (f) this.cast?.drawPickups(f);
    fx.step(dt);
    this.layers.crowd.sort();
    this.layers.low.sort();
    this.app.render();
  }

  /** Whether the camera is still on its way from the menu to whoever plays, or back. Nobody is to be told anything yet. */
  get travels(): boolean {
    return this.descent.goes;
  }
  /** The same, or it has not even set off: what is seen goes some instants after the news. */
  get isAway(): boolean {
    return this.travels || this.shown.inMenu;
  }

  /** Nothing is seen yet: the land has not arrived. */
  get isHidden(): boolean {
    return this.hidden === 1;
  }

  private hide(dark: number): void {
    if (dark === this.hidden) return;
    this.hidden = dark;
    this.app.canvas.style.opacity = String(1 - dark);
  }

  /** Whether whoever opened the pass falls on the screen. If it is outside, from far it is seen better. */
  private seesAFall(): boolean {
    const fallen = this.cast?.fallen(),
      { x, y, width, height } = this.frame;
    return !!fallen && Math.abs(fallen.x - x) < width / 2 && Math.abs(fallen.y - y) < height / 2;
  }

  /** It follows the player and looks a little towards where they aim, without leaving the beast. */
  private moveCamera(dt: number, f: FrameData | null, w: number, h: number, away: number): void {
    const { fx } = this.scene;
    let tx = menuCenter(w),
      ty: number = MENU_MIDDLE,
      follows = 7;
    if (f && !this.isFar(f)) {
      const { gazes } = this;
      follow(f, f.b.leg === Leg.Village, w, h, gazes);
      tx = gazes.x;
      ty = gazes.y - (this.headroom?.step(dt, f, tx, gazes.y, w, h, this.scale) ?? 0);
      tx += ((this.outing?.middle ?? tx) - tx) * away;
      ty -= ty * away;
      // First at the one that falls. Then the sun comes up ahead of the beast, and everybody looks at it.
      if (f.b.phase === Phase.Won && isLastNight(f.b.leg) && !this.calm) {
        const fallen = this.cast?.fallen();
        tx = fallen ? fallen.x : Math.max(0, lastSeen(ARENA_RX).right - w / 2);
        ty = fallen ? fallen.y : 0;
        follows = fallen ? 3 : 1.6;
      }
    }
    // While everybody slept, the village was left behind.
    const k = this.beast.isDark ? 1 : 1 - Math.exp(-dt * follows);
    this.descent.move(this.frame, tx, ty, k);
    if (this.look) {
      this.frame.x = this.look.x;
      this.frame.y = this.look.y;
    }
    fx.shake = Math.max(0, fx.shake - dt * 22);
  }

  /** The world, with the camera in the middle of the screen. */
  private place(w: number, h: number): void {
    const { fx } = this.scene;
    const sx = this.calm ? 0 : rnd(-1, 1) * fx.shake,
      sy = this.calm ? 0 : rnd(-1, 1) * fx.shake;
    const { world } = this.layers;
    world.position.set(this.snap(w / 2 - this.frame.x + sx), this.snap(h / 2 - this.frame.y + sy));
    const { seen } = this;
    seen.x = w / 2 - world.x;
    seen.y = h / 2 - world.y;
    seen.width = w;
    seen.height = h;
  }

  private snap(n: number): number {
    return Math.round(n * this.scale) / this.scale;
  }
}
