import { GlProgram, Mesh, MeshGeometry, Shader, UniformGroup, type Texture } from 'pixi.js';
import { SHELL_H, SHELL_W, LIP } from '../art/land.ts';
import { TILE } from '../art/biomes.ts';
import { hex } from '../art/paint.ts';
import type { Biome } from '../entities/biomes.ts';

// What covers whole surfaces: the land, what grows or settles on the shell, what passes over the floor and the light of
// lava and of the northern lights. The land and the shell know two biomes at once, and where the border between them is.

const VERTEX = `#version 300 es
in vec2 aPosition;
out vec2 vWorld;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec4 uBox;
void main() {
  vWorld = aPosition * uBox.zw + uBox.xy;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(vWorld, 1.0)).xy, 0.0, 1.0);
}`;

const COMMON = `#version 300 es
precision highp float;
precision highp int;
in vec2 vWorld;
out vec4 finalColor;
uniform sampler2D uClouds;
uniform float uScroll;
uniform float uBorder;
uniform float uTime;
uniform float uDark;
uniform vec4 uKind;
vec4 cloud(vec2 at) { return texelFetch(uClouds, ivec2(floor(at)) & 255, 0); }
// The border goes with the land, and it is as ragged as it.
bool beyond(vec2 land) {
  float far = land.x - uScroll - uBorder;
  if (abs(far) > 145.0) return far > 0.0;
  float n = (cloud(land * 0.5).r - 0.5) * 190.0 + (cloud(land).g - 0.5) * 70.0 + (cloud(land).b - 0.5) * 26.0;
  return far + n > 0.0;
}
// Of all that is on the shell, only what burns is so red.
bool burns(vec3 color) { return color.r - color.b > 0.5; }
// Heat runs along the cracks.
float heat(vec2 at) {
  return cloud(at * 0.6 + vec2(floor(uTime * 10.0) * 1.1, floor(uTime * 10.0) * 0.4)).r;
}
// The outline of the shell with its side.
bool under(vec2 at) {
  vec2 a = at / vec2(${SHELL_W / 2}.0, ${(SHELL_H - LIP) / 2}.0);
  vec2 b = (at - vec2(0.0, ${LIP}.0)) / vec2(${SHELL_W / 2}.0, ${(SHELL_H - LIP) / 2}.0);
  return dot(a, a) < 1.0 || (at.y > 0.0 && dot(b, b) < 1.0);
}
`;

const LAND = `${COMMON}
uniform sampler2D uLandA;
uniform sampler2D uMoreA;
uniform sampler2D uLandB;
uniform sampler2D uMoreB;
uniform vec3 uLiquidA[4];
uniform vec3 uLiquidB[4];
uniform vec4 uFlowA;
uniform vec4 uFlowB;
void main() {
  // The shell covers it.
  if (under(vWorld * 1.03)) {
    finalColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  vec2 land = floor(vWorld + vec2(uScroll, 0.0));
  ivec2 at = ivec2(land) & ${TILE - 1};
  bool next = beyond(land);
  vec3 color = next ? texelFetch(uLandB, at, 0).rgb : texelFetch(uLandA, at, 0).rgb;
  float deep = next ? texelFetch(uMoreB, at, 0).g : texelFetch(uMoreA, at, 0).g;
  if (deep > 0.1) {
    vec4 flow = next ? uFlowB : uFlowA;
    bool ice = (next ? uKind.y : uKind.x) > 1.5;
    float t = floor(uTime * 9.0) / 9.0;
    // What is at the bottom goes by slower than the shore: it is further away.
    vec2 low = land - vec2(uScroll * flow.z, 0.0);
    float a = cloud(low * flow.w - flow.xy * t).g;
    float b = cloud(low * flow.w * vec2(0.5, 0.8) + flow.yx * t * 0.7 + 40.0).r;
    float level = a * 0.6 + b * 0.55 - 0.06;
    if (ice) level = level * 0.9 + 0.12 - (deep - 0.23) * 0.42;
    else if ((next ? uKind.y : uKind.x) > 0.5) {
      // Lava: dark at its shore, and with a crust that floats on it.
      level = level * 1.25 - 0.18 + min(0.0, (deep - 0.62) * 0.75);
      if (b > 0.6 && a > 0.46 && deep > 0.4) level = a > 0.52 ? -1.0 : 0.1;
    } else if (deep < 0.42) level += 0.24 * step(0.5, fract(deep * 9.0 + t * 0.5));
    int i = clamp(int(level * 4.0), 0, 3);
    color = next ? uLiquidB[i] : uLiquidA[i];
    if (level < -0.5) color = vec3(0.28, 0.12, 0.2);
  }
  // Where one ends, the other one starts with a line of shade.
  if (next && !beyond(land + vec2(0.0, 2.0))) color *= vec3(0.72, 0.68, 0.8);
  finalColor = vec4(color, 1.0);
}`;

const SHELL = `${COMMON}
uniform sampler2D uShellA;
uniform sampler2D uShellB;
void main() {
  ivec2 at = ivec2(floor(vWorld)) - ivec2(${-SHELL_W / 2}, ${-(SHELL_H - LIP) / 2});
  vec4 color = texelFetch(uShellA, at, 0);
  if (color.a < 0.5) discard;
  // What settles on it comes from ahead as well, and takes longer.
  float far = vWorld.x - uBorder - 90.0;
  if (abs(far) < 210.0)
    far += (cloud(vec2(at) * 0.7).r * 0.55 + cloud(vec2(at)).g * 0.3 + cloud(vec2(at)).b * 0.15 - 0.5) * 420.0;
  if (far > 0.0) color = texelFetch(uShellB, at, 0);
  float kind = far > 0.0 ? uKind.y : uKind.x;
  vec2 here = vec2(at);
  if (kind > 1.5) {
    // The snow glitters, each point in its moment.
    float when = fract(uTime * 0.35 + cloud(here + 17.0).b * 7.0);
    if (color.r > 0.72 && cloud(here).b > 0.985 && when < 0.16) color.rgb = vec3(1.0);
  } else if (kind > 0.5) {
    if (burns(color.rgb)) {
      float hot = heat(here);
      color.rgb = hot > 0.62 ? vec3(1.0, 0.69, 0.27) : hot > 0.45 ? vec3(0.94, 0.44, 0.18) : hot > 0.3 ? vec3(0.76, 0.23, 0.2) : vec3(0.48, 0.12, 0.21);
    }
  } else if (color.g > color.r * 1.12 && color.g > color.b * 1.2) {
    // Gusts that comb the grass.
    vec2 blown = here * vec2(0.7, 1.5) + vec2(uTime * 38.0, -uTime * 16.0);
    float gust = cloud(blown).r * 0.75 + cloud(blown).g * 0.25;
    if (gust > 0.6) color.rgb *= gust > 0.66 ? vec3(1.16, 1.13, 1.04) : vec3(1.08, 1.06, 1.02);
  }
  finalColor = vec4(color.rgb, 1.0);
}`;

const VEIL = `${COMMON}
uniform vec4 uVeilA;
uniform vec4 uVeilB;
uniform vec4 uPassA;
uniform vec4 uPassB;
uniform vec2 uNightly;
void main() {
  vec2 land = floor(vWorld + vec2(uScroll, 0.0));
  bool next = beyond(land);
  vec4 veil = next ? uVeilB : uVeilA;
  vec4 pass = next ? uPassB : uPassA;
  bool ice = (next ? uKind.y : uKind.x) > 1.5;
  float alpha = veil.a * mix(1.0, next ? uNightly.y : uNightly.x, uDark);
  // Over what is played, less of it.
  if (under(vWorld)) alpha *= ice ? 1.0 - uDark : 0.5;
  float gone = uScroll * pass.y + (ice ? uTime * 62.0 : uTime * 3.0);
  vec2 at = floor(vWorld + vec2(gone, 0.0));
  float n = cloud(at * pass.zw).r * 0.62 + cloud(at * pass.zw * 1.7 + 90.0).g * 0.38;
  // It is not always there: it comes and goes with the land.
  float when = cloud(vec2(gone * 0.11, vWorld.y * 0.12)).r;
  float much = pass.x + (when - 0.5) * 0.5;
  float edge = n - (1.0 - much);
  if (ice) {
    // Snow that the wind drags along the floor.
    edge -= 0.05;
    if (edge < 0.0 || cloud(at * vec2(0.5, 1.0)).b < 0.62) discard;
    finalColor = vec4(veil.rgb, 1.0) * alpha * min(1.0, edge * 9.0);
    return;
  }
  if (edge < 0.0) {
    // The sun between the crowns: warm shafts that go by with the wood.
    if ((next ? uKind.y : uKind.x) > 0.5 || uDark > 0.9) discard;
    float s = land.x * 0.8 + land.y * 0.6;
    float ray = cloud(vec2(s * 0.35, floor(uTime * 0.6) * 0.0 + 30.0)).r * 0.6 + cloud(vec2(s * 0.8, 12.0)).g * 0.4;
    if (ray < 0.54) discard;
    finalColor = vec4(1.0, 0.92, 0.5, 1.0) * (ray > 0.62 ? 0.17 : 0.09) * (1.0 - uDark);
    return;
  }
  finalColor = vec4(veil.rgb, 1.0) * alpha * (edge > 0.07 ? 1.0 : 0.55);
}`;

/** Under the shell, no light of the land is seen. */
const GLOW = `${COMMON}
uniform sampler2D uMoreA;
uniform sampler2D uMoreB;
uniform sampler2D uShellA;
uniform sampler2D uShellB;
void main() {
  vec2 land = floor(vWorld + vec2(uScroll, 0.0));
  ivec2 at = ivec2(land) & ${TILE - 1};
  bool next = beyond(land);
  float kind = next ? uKind.y : uKind.x;
  vec2 more = next ? texelFetch(uMoreB, at, 0).rg : texelFetch(uMoreA, at, 0).rg;
  bool shell = under(vWorld);
  vec3 light = vec3(0.0);
  if (kind > 1.5) {
    // Curtains that fold slowly, and what of them the ice gives back.
    float w = vWorld.x * 0.011 + vWorld.y * 0.005;
    float fold = sin(w * 2.1 + uTime * 0.21 + sin(vWorld.y * 0.02 + uTime * 0.13) * 1.3) * 0.5 + 0.5;
    float fine = sin(w * 9.0 - uTime * 0.5 + sin(w * 3.0) * 2.0) * 0.5 + 0.5;
    float k = fold * fold * (0.62 + 0.38 * fine);
    vec3 hue = mix(vec3(0.35, 1.0, 0.72), vec3(0.74, 0.5, 1.0), sin(w * 1.4 - uTime * 0.16) * 0.5 + 0.5);
    light = hue * k * (shell ? 0.08 : more.g > 0.1 ? 0.95 : 0.55);
  } else if (kind > 0.5 && !shell) {
    float beat = 0.9 + 0.1 * sin(uTime * 1.7 + land.x * 0.02);
    light = more.r > 0.97 ? vec3(1.0, 0.94, 0.8) : vec3(1.0, 0.5, 0.26) * more.r * beat;
  } else if (kind > 0.5) {
    // What burns on the shell is seen at night too.
    ivec2 on = ivec2(floor(vWorld)) - ivec2(${-SHELL_W / 2}, ${-(SHELL_H - LIP) / 2});
    vec4 own = next ? texelFetch(uShellB, on, 0) : texelFetch(uShellA, on, 0);
    if (own.a > 0.5 && burns(own.rgb)) light = vec3(1.0, 0.92, 0.85) * (0.45 + 0.55 * heat(vec2(on)));
  } else if (!shell && more.g > 0.1) {
    // The moon on the water.
    float t = floor(uTime * 6.0) / 6.0;
    if (cloud(land * vec2(0.8, 1.6) - vec2(9.0, 5.0) * t).g > 0.6) light = vec3(0.62, 0.8, 1.0) * 0.8;
  }
  finalColor = vec4(light * uDark, 1.0);
}`;

const floats = (...values: number[]): Float32Array => new Float32Array(values);
const unit = (color: string): number[] => hex(color).map((c) => c / 255);
const four = (value: Float32Array, size = 1): object =>
  size > 1 ? { value, type: 'vec3<f32>', size } : { value, type: 'vec4<f32>' };

/** What a biome needs on the graphics card. */
export interface Ground {
  land: Texture;
  more: Texture;
  shell: Texture;
}

type Plane = Mesh<MeshGeometry, Shader>;
type Values = Record<string, Float32Array | number>;

export class Terrain {
  readonly land: Plane;
  readonly shell: Plane;
  readonly veil: Plane;
  readonly glow: Plane;
  private readonly shared: UniformGroup;
  private readonly own: UniformGroup;
  private readonly boxes: UniformGroup[] = [];
  private readonly shaders: Shader[] = [];

  constructor(clouds: Texture) {
    this.shared = new UniformGroup({
      uScroll: { value: 0, type: 'f32' },
      uBorder: { value: 1e5, type: 'f32' },
      uTime: { value: 0, type: 'f32' },
      uDark: { value: 0, type: 'f32' },
      uKind: { value: floats(0, 0, 0, 0), type: 'vec4<f32>' },
    });
    this.own = new UniformGroup({
      uLiquidA: four(new Float32Array(12), 4),
      uLiquidB: four(new Float32Array(12), 4),
      uFlowA: four(new Float32Array(4)),
      uFlowB: four(new Float32Array(4)),
      uVeilA: four(new Float32Array(4)),
      uVeilB: four(new Float32Array(4)),
      uPassA: four(new Float32Array(4)),
      uPassB: four(new Float32Array(4)),
      uNightly: { value: new Float32Array(2), type: 'vec2<f32>' },
    } as never);
    const make = (name: string, fragment: string, textures: string[]): Plane => {
      const box = new UniformGroup({ uBox: { value: new Float32Array(4), type: 'vec4<f32>' } });
      const resources: Record<string, unknown> = { box, shared: this.shared, own: this.own, uClouds: clouds.source };
      for (const texture of textures) resources[texture] = clouds.source;
      const shader = new Shader({ glProgram: GlProgram.from({ vertex: VERTEX, fragment, name }), resources });
      const geometry = new MeshGeometry({
        positions: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
        uvs: new Float32Array(8),
        indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
      });
      this.boxes.push(box);
      this.shaders.push(shader);
      return new Mesh({ geometry, shader });
    };
    this.land = make('land', LAND, ['uLandA', 'uMoreA', 'uLandB', 'uMoreB']);
    this.shell = make('shell', SHELL, ['uShellA', 'uShellB']);
    this.veil = make('veil', VEIL, []);
    this.glow = make('glow', GLOW, ['uMoreA', 'uMoreB', 'uShellA', 'uShellB']);
    const shell = this.boxes[1].uniforms as Values;
    (shell.uBox as Float32Array).set([-SHELL_W / 2, -(SHELL_H - LIP) / 2, SHELL_W, SHELL_H]);
  }

  /** Behind the border, `a`; ahead of it, `b`. */
  between(a: Biome, ga: Ground, b: Biome, gb: Ground): void {
    const u = this.own.uniforms as unknown as Record<string, Float32Array>;
    for (const [side, biome, ground] of [
      ['A', a, ga],
      ['B', b, gb],
    ] as const) {
      const { liquid, flow, veil } = biome;
      u[`uLiquid${side}`].set(liquid.flatMap(unit));
      u[`uFlow${side}`].set(flow);
      u[`uVeil${side}`].set([...unit(veil.color), veil.alpha]);
      u[`uPass${side}`].set([veil.much, veil.speed - 0, ...veil.size]);
      u.uNightly[side === 'A' ? 0 : 1] = veil.night;
      for (const shader of this.shaders)
        for (const [name, texture] of [
          [`uLand${side}`, ground.land],
          [`uMore${side}`, ground.more],
          [`uShell${side}`, ground.shell],
        ] as const)
          if (name in shader.resources) shader.resources[name] = texture.source;
    }
    ((this.shared.uniforms as Values).uKind as Float32Array).set([a.shines, b.shines, 0, 0]);
    this.own.update();
  }

  draw(scroll: number, border: number, time: number, dark: number, x: number, y: number, w: number, h: number): void {
    const u = this.shared.uniforms as Values;
    u.uScroll = scroll;
    u.uBorder = border;
    u.uTime = time;
    u.uDark = dark;
    for (const i of [0, 2, 3]) {
      const box = (this.boxes[i].uniforms as Values).uBox as Float32Array;
      box[0] = Math.floor(x) - 1;
      box[1] = Math.floor(y) - 1;
      box[2] = Math.ceil(w) + 3;
      box[3] = Math.ceil(h) + 3;
    }
  }
}
