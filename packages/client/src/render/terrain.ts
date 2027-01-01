import { GlProgram, Mesh, Shader, UniformGroup, type MeshGeometry, type Renderer, type TextureSource } from 'pixi.js';
import type { BiomeId } from '@ce/shared';
import { LIP, SHELL_H, SHELL_W, TRAILS } from '../art/land.ts';
import { BIOME_CARDS } from '../entities/biomes/index.ts';
import { compileApart, introduce, square } from './program.ts';
import { PROGRAMS, VERTEX, type Surface } from './surfaces.ts';

/** What the graphics card has of a biome: its pictures, as `Country` says. */
export interface Ground {
  land: TextureSource;
  shell: TextureSource;
}
/** Where the beast walks, or walked. Null is the meadow, which is there while no biome has arrived. */
export type Place = BiomeId | null;

type Plane = Mesh<MeshGeometry, Shader>;
/** Less than any biome. */
const MEADOW = -1;

/** The four surfaces that cover everything. Whoever makes it says where each one goes. */
export class Terrain {
  readonly planes: Readonly<Record<Surface, Plane>>;
  private readonly now = new Float32Array(4);
  private readonly kinds = new Int32Array([MEADOW, MEADOW]);
  /** How far from the heart the shell is already that of `ahead`, whatever the border says. 0 if it is not. */
  private readonly forest = new Float32Array(2);
  /** One for each bed that opens: `uTrodden` has room for as many. */
  private readonly trodden = new Float32Array(TRAILS.length);
  /** The part of the world that each one covers. The shell never changes. */
  private readonly screen = new Float32Array(4);

  /** Null if this card or its driver do not accept them all. `calm`: for whoever asked for less motion. */
  static async make(renderer: Renderer, clouds: TextureSource, calm: boolean): Promise<Terrain | null> {
    const programs = Object.entries(PROGRAMS).map(([name, write]) =>
      GlProgram.from({ vertex: VERTEX, fragment: write(BIOME_CARDS), name }),
    );
    if (!(await compileApart(renderer, programs))) return null;
    const terrain = new Terrain(programs, clouds, calm);
    await introduce(
      renderer,
      Object.values(terrain.planes).flatMap(({ shader }) => shader ?? []),
    );
    return terrain;
  }

  /** What every surface has, and what stands for the pictures of the meadow. */
  private readonly clouds: TextureSource;

  private constructor(programs: readonly GlProgram[], clouds: TextureSource, calm: boolean) {
    this.clouds = clouds;
    const shared = new UniformGroup({
      uNow: { value: this.now, type: 'vec4<f32>' },
      uKinds: { value: this.kinds, type: 'vec2<i32>' },
      uForest: { value: this.forest, type: 'vec2<f32>' },
      uWind: { value: calm ? 0 : 1, type: 'f32' },
      uTrodden: { value: this.trodden, type: 'vec4<f32>' },
    });
    const everywhere = new Float32Array([-SHELL_W / 2, -(SHELL_H - LIP) / 2, SHELL_W, SHELL_H]);
    const names = Object.keys(PROGRAMS) as Surface[];
    const planes = names.map((name, i) => {
      const box = new UniformGroup({
        uBox: { value: name === 'shell' ? everywhere : this.screen, type: 'vec4<f32>' },
      });
      const resources = {
        box,
        shared,
        uClouds: clouds,
        uLandA: clouds,
        uLandB: clouds,
        uShellA: clouds,
        uShellB: clouds,
      };
      return [name, new Mesh({ geometry: square(), shader: new Shader({ glProgram: programs[i], resources }) })];
    });
    this.planes = Object.fromEntries(planes) as Record<Surface, Plane>;
  }

  /**
   * Behind the border, `behind`, and beyond it, `ahead`. What is not the meadow needs its pictures. Those that were there
   * before are let go, since they may be taken away from the graphics card.
   */
  between(behind: Place, a: Ground | null, ahead: Place, b: Ground | null): void {
    const { clouds } = this;
    this.kinds.set([behind ?? MEADOW, ahead ?? MEADOW]);
    for (const { shader } of Object.values(this.planes)) {
      if (!shader) continue;
      const { resources } = shader;
      [resources.uLandA, resources.uShellA] = [a?.land ?? clouds, a?.shell ?? clouds];
      [resources.uLandB, resources.uShellB] = [b?.land ?? clouds, b?.shell ?? clouds];
    }
  }

  /** How many steps of the path to that bed are trodden. */
  tread(bed: number, steps: number): void {
    this.trodden[bed] = steps;
  }

  /** The rectangle is the part of the world on the screen. */
  draw(
    scroll: number,
    border: number,
    time: number,
    dark: number,
    x: number,
    y: number,
    w: number,
    h: number,
    forest = 0,
  ): void {
    this.forest[0] = forest;
    const { now, screen } = this;
    now[0] = scroll;
    now[1] = border;
    now[2] = time;
    now[3] = dark;
    screen[0] = Math.floor(x) - 1;
    screen[1] = Math.floor(y) - 1;
    screen[2] = Math.ceil(w) + 3;
    screen[3] = Math.ceil(h) + 3;
  }
}
