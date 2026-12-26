import { type Assets } from './art.ts';
import {
  Assets as Loader,
  Container,
  GlProgram,
  Mesh,
  MeshGeometry,
  RenderTexture,
  Shader,
  Sprite,
  Texture,
  UniformGroup,
  type Renderer,
} from 'pixi.js';

/**
 * SPIKE: ways to light the night, chosen with `?luz=`. Not production code; see the report of the spike.
 * - hoy: what the game does now (dark veil and additive lights over everything).
 * - barata: the floor is tinted with one colour and light pools are added under the characters. No extra pass.
 * - mapa: the floor is multiplied by a light map of one texel per world pixel, in dithered bands.
 * - fina: like mapa, with a colour ramp per band and shadows cast by the characters.
 */
export type NightMode = 'hoy' | 'barata' | 'mapa' | 'fina';
const query = new URLSearchParams(location.search);
export const NIGHT_MODE = (query.get('luz') ?? 'hoy') as NightMode;
const BANDS = Number(query.get('bandas') ?? 6);
/** Negative controls for the shimmer test: dither fixed to the screen, and lights at fractions of a pixel. */
const SCREEN_DITHER = query.get('ancla') === 'pantalla';
const WHOLE = query.get('fraccion') === '1' ? (n: number) => n : Math.round;
const DITHER = Number(query.get('tramado') ?? 0.55);
export const POSTS: readonly (readonly [number, number])[] =
  query.get('faroles') === '0'
    ? []
    : [
        [-60, -60],
        [52, -104],
        [-34, 56],
        [160, -40],
        [160, 104],
        [-60, 104],
        [252, -22],
      ];

/** `&arte=a`: stills of the art direction instead of the art of today. */
export const ART_A = query.get('arte') === 'a';
export async function directionA(assets: Assets): Promise<Assets> {
  const files = import.meta.glob<string>('./spike-art/*.png', { eager: true, query: '?url', import: 'default' });
  const found = new Map<string, Texture>();
  for (const [path, url] of Object.entries(files)) {
    const texture = await Loader.load<Texture>(url);
    texture.source.scaleMode = 'nearest';
    found.set(path.replace(/^.*\/|\.png$/g, ''), texture);
  }
  return {
    ...assets,
    sprite: (name) => found.get(name) ?? assets.sprite(name),
    shell: found.get('shell')!,
    ground: found.get('ground')!,
  };
}

type Rgb = readonly [number, number, number];
const rgb = (c: number): Rgb => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const mix3 = (a: Rgb, b: Rgb, k: number): Rgb => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const smooth = (k: number): number => k * k * (3 - 2 * k);
const pack = ([r, g, b]: Rgb): number =>
  (Math.round(Math.min(1, r) * 255) << 16) | (Math.round(Math.min(1, g) * 255) << 8) | Math.round(Math.min(1, b) * 255);

const DAY: Rgb = [1, 1, 1];
const SUNSET = rgb(0xe0a08c);
const NIGHT = rgb(0x463e84);
/** The darkest a character gets, whatever the distance to the lights. `minimo`: 0 as dark as the floor, 1 the proposal, 2 none. */
const LEAST = Number(query.get('minimo') ?? 1);
const FLOOR: Rgb = LEAST > 1 ? mix3(rgb(0x9e92d0), DAY, LEAST - 1) : mix3(NIGHT, rgb(0x9e92d0), LEAST);
export const DUSK_SECONDS = 3;
/** Lights are wider than tall, like everything on the floor. */
const SQUASH = 1.18;
const LIGHT_SIZE = 128;

function phase(k: number, night: Rgb): Rgb {
  return k < 0.45 ? mix3(DAY, SUNSET, smooth(k / 0.45)) : mix3(SUNSET, night, smooth((k - 0.45) / 0.55));
}

function canvasTexture(w: number, h: number, shade: (x: number, y: number) => number, scaleMode: 'linear' | 'nearest') {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) image.data.set([255, 255, 255, shade(x, y) * 255], (y * w + x) * 4);
  ctx.putImageData(image, 0, 0);
  const texture = Texture.from(canvas);
  texture.source.scaleMode = scaleMode;
  return texture;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const VERTEX = `#version 300 es
in vec2 aPosition;
out vec2 vWorld;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec2 uOrigin;
uniform vec2 uSize;
void main() {
  // The mesh sits at the origin of the world, so its own coordinates are world pixels.
  vWorld = aPosition * uSize + uOrigin;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(vWorld, 1.0)).xy, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
in vec2 vWorld;
out vec4 finalColor;
uniform sampler2D uLight;
uniform vec2 uOrigin;
uniform vec3 uAmbient;
uniform float uBands;
uniform float uDither;
uniform float uRamp;
uniform float uScreen;
const float BAYER[16] = float[16](${BAYER.map((n) => (n / 16).toFixed(4)).join(', ')});
void main() {
  ivec2 p = ivec2(floor(vWorld));
  vec3 light = texelFetch(uLight, p - ivec2(uOrigin), 0).rgb;
  float level = max(light.r, max(light.g, light.b));
  float shown = level;
  if (uBands > 0.0) {
    ivec2 cell = uScreen > 0.0 ? ivec2(gl_FragCoord.xy / uScreen) : p;
    float d = (BAYER[(cell.y & 3) * 4 + (cell.x & 3)] - 0.5) * uDither;
    shown = clamp(floor(level * uBands + d * step(0.004, level)), 0.0, uBands) / uBands;
  }
  vec3 hue = light / max(level, 0.004);
  // The ramp goes through a warm dusk colour, so the edge of a light is not a dirty mix of blue and yellow.
  vec3 lit = mix(uAmbient, hue, shown);
  vec3 ramp = shown < 0.5
    ? mix(uAmbient, vec3(0.62, 0.40, 0.52) * mix(vec3(1.0), hue, 0.5), shown * 2.0)
    : mix(vec3(0.62, 0.40, 0.52) * mix(vec3(1.0), hue, 0.5), mix(hue, vec3(1.0), 0.45), shown * 2.0 - 1.0);
  finalColor = vec4(mix(lit, max(ramp, uAmbient), uRamp), 1.0);
}`;

interface Light {
  x: number;
  y: number;
  r: number;
  color: Rgb;
  k: number;
}

export class Night {
  /** Goes between the floor and the characters. */
  readonly layer = new Container();
  /** 0 by day, 1 at night; moves in a straight line so that dusk lasts exactly DUSK_SECONDS. */
  dark = 0;
  private readonly lights: Light[] = [];
  private readonly flashes: (Light & { life: number; max: number })[] = [];
  private readonly glow!: Texture;
  private readonly pools = new Map<number, Texture>();
  private readonly sprites: Sprite[] = [];
  private readonly scene = new Container();
  private readonly map = RenderTexture.create({ width: 8, height: 8, scaleMode: 'nearest' });
  private readonly uniforms = new UniformGroup({
    uOrigin: { value: new Float32Array(2), type: 'vec2<f32>' },
    uSize: { value: new Float32Array(2), type: 'vec2<f32>' },
    uAmbient: { value: new Float32Array(3), type: 'vec3<f32>' },
    uBands: { value: BANDS, type: 'f32' },
    uDither: { value: DITHER, type: 'f32' },
    uScreen: { value: 0, type: 'f32' },
    uRamp: { value: query.has('rampa') ? 1 : 0, type: 'f32' },
  });

  constructor() {
    if (NIGHT_MODE === 'barata') return;
    const half = LIGHT_SIZE / 2;
    const falloff = (x: number, y: number): number =>
      Math.max(0, 1 - Math.hypot(x + 0.5 - half, y + 0.5 - half) / half) ** 1.25;
    this.glow = canvasTexture(LIGHT_SIZE, LIGHT_SIZE, falloff, 'linear');
    const quad = new MeshGeometry({
      positions: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
      uvs: new Float32Array(8),
      indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });
    const shader = new Shader({
      glProgram: GlProgram.from({ vertex: VERTEX, fragment: FRAGMENT, name: 'night' }),
      resources: { night: this.uniforms, uLight: this.map.source },
    });
    const mesh = new Mesh({ geometry: quad, shader });
    mesh.blendMode = 'multiply';
    this.layer.addChild(mesh);
  }

  /** Cheap mode: bands and dither come in the picture, one per radius, so there is nothing to compute while playing. */
  private pool(r: number): Texture {
    let t = this.pools.get(r);
    if (!t) {
      const h = Math.round(r / SQUASH);
      t = canvasTexture(
        r * 2,
        h * 2,
        (x, y) => {
          const v = Math.max(0, 1 - Math.hypot((x + 0.5 - r) / r, (y + 0.5 - h) / h)) ** 1.25;
          const d = (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * DITHER;
          return v > 0 ? Math.max(0, Math.min(BANDS, Math.floor(v * BANDS + d))) / BANDS : 0;
        },
        'nearest',
      );
      this.pools.set(r, t);
    }
    return t;
  }

  /** Call once per frame before adding lights. */
  begin(dt: number, night: boolean): void {
    this.lights.length = 0;
    const step = dt / DUSK_SECONDS;
    this.dark = Math.max(0, Math.min(1, this.dark + (night ? step : -step)));
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.life -= dt;
      if (f.life <= 0) this.flashes.splice(i, 1);
      else this.add(f.x, f.y, f.r, f.color, (f.k * f.life) / f.max);
    }
  }

  add(x: number, y: number, r: number, color: number | Rgb, k: number): void {
    // Lamps come on during the second half of dusk.
    const strength = k * smooth(Math.max(0, Math.min(1, (this.dark - 0.35) / 0.65)));
    if (strength < 0.01) return;
    // Whole world pixels: a light that moves by fractions would make the dither boil.
    this.lights.push({
      x: WHOLE(x),
      y: WHOLE(y),
      r,
      color: typeof color === 'number' ? rgb(color) : color,
      k: strength,
    });
  }

  flash(x: number, y: number, r: number, color: number, seconds: number): void {
    this.flashes.push({ x, y, r, color: rgb(color), k: 1, life: seconds, max: seconds });
  }

  get ambient(): Rgb {
    return phase(this.dark, NIGHT);
  }

  /** Tint of whatever stands at a point. It never gets darker than FLOOR. */
  tintAt(x: number, y: number, base = 0xffffff): number {
    if (this.dark === 0) return base;
    let r = 1,
      g = 1,
      b = 1;
    for (const l of this.lights) {
      const d = Math.hypot(x - l.x, (y - l.y) * SQUASH) / l.r;
      if (d >= 1) continue;
      const v = (1 - d) * l.k;
      r *= 1 - v * l.color[0];
      g *= 1 - v * l.color[1];
      b *= 1 - v * l.color[2];
    }
    // Straight to the night, without the orange of the sunset. Not shown to be better: see the report.
    const floor = mix3(DAY, FLOOR, smooth(this.dark)),
      own = rgb(base);
    return pack([own[0] * mix(1, floor[0], r), own[1] * mix(1, floor[1], g), own[2] * mix(1, floor[2], b)]);
  }

  /** Lays a long shadow away from the strongest light around the feet, or hides it when none is strong enough. */
  cast(long: Sprite, feet: Sprite): void {
    let most = 0.12;
    long.visible = false;
    if (this.dark === 0) return;
    for (const l of this.lights) {
      const dx = feet.x - l.x,
        dy = feet.y - l.y,
        d = Math.hypot(dx, dy),
        v = (1 - d / l.r) * l.k;
      if (v <= most || d <= 9) continue;
      most = v;
      long.visible = true;
      long.rotation = Math.atan2(dy, dx);
    }
    long.position.copyFrom(feet.position);
    long.scale.set(0.9 + (1 - most) * 0.8, feet.scale.x);
    long.alpha = 0.25 + most * 0.35;
  }

  /** Call when every light has been added. `left` and `top` are the corner of the screen in world pixels. */
  finish(renderer: Renderer, left: number, top: number, w: number, h: number): void {
    const cheap = NIGHT_MODE === 'barata';
    this.layer.visible = this.dark > 0;
    if (!this.layer.visible) return;
    const parent = cheap ? this.layer : this.scene;
    this.lights.forEach((l, i) => {
      let s = this.sprites[i];
      if (!s) {
        s = new Sprite(cheap ? Texture.EMPTY : this.glow);
        s.anchor.set(0.5);
        s.blendMode = cheap ? 'add' : 'screen';
        parent.addChild(s);
        this.sprites[i] = s;
      }
      s.visible = true;
      s.position.set(l.x, l.y);
      if (cheap) s.texture = this.pool(l.r);
      else s.scale.set((l.r * 2) / LIGHT_SIZE, (l.r * 2) / LIGHT_SIZE / SQUASH);
      s.tint = pack(l.color);
      s.alpha = l.k * (cheap ? 0.3 : 1);
    });
    for (let i = this.lights.length; i < this.sprites.length; i++) this.sprites[i].visible = false;
    if (cheap) return;

    const width = Math.ceil(w) + 2,
      height = Math.ceil(h) + 2;
    if (this.map.width !== width || this.map.height !== height) this.map.resize(width, height);
    const x = Math.floor(left),
      y = Math.floor(top);
    this.scene.position.set(-x, -y);
    const u = this.uniforms.uniforms;
    u.uOrigin.set([x, y]);
    u.uSize.set([width, height]);
    u.uAmbient.set(this.ambient);
    if (SCREEN_DITHER) u.uScreen = 2;
    renderer.render({ container: this.scene, target: this.map, clear: true, clearColor: [0, 0, 0, 1] });
  }
}

/** A lamp post and the warning of an area attack, only to judge the light with them. */
export function spikeTextures(slamRadius: number): { post: Texture; slam: Texture } {
  const make = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): Texture => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext('2d')!);
    const texture = Texture.from(canvas);
    texture.source.scaleMode = 'nearest';
    return texture;
  };
  const post = make(12, 26, (g) => {
    const box = (c: string, x: number, y: number, w: number, h: number): void => {
      g.fillStyle = c;
      g.fillRect(x, y, w, h);
    };
    box('#1d1230', 1, 2, 5, 24);
    box('#8a5a3c', 2, 3, 3, 22);
    box('#b98434', 2, 3, 1, 22);
    box('#1d1230', 4, 1, 8, 9);
    box('#8a5a3c', 5, 2, 6, 1);
    box('#ffd97a', 5, 3, 6, 6);
    box('#fff6cf', 6, 4, 4, 4);
  });
  const size = slamRadius * 2 + 2;
  const slam = make(size, size, (g) => {
    const image = g.createImageData(size, size);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const d = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2);
        if (d > slamRadius) continue;
        const edge = d > slamRadius - 2,
          line = !edge && d > slamRadius - 3;
        const alpha = edge || line ? 1 : (x + y) % 8 < 3 ? 0.45 : 0.16;
        image.data.set(line ? [255, 208, 176, 255] : [255, 59, 78, alpha * 255], (y * size + x) * 4);
      }
    g.putImageData(image, 0, 0);
  });
  return { post, slam };
}
