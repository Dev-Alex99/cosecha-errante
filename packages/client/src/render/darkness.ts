import {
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
  type WebGLRenderer,
} from 'pixi.js';
import { raster } from '../art/paint.ts';
import { SQUASH, type Shade } from './shade.ts';

/** Fewer make hard steps and more are not noticed. */
const BANDS = 6;
/** How far the pattern that melts one band into the next goes, in bands. */
const DITHER = 0.55;
const LIGHT_SIZE = 128;

const VERTEX = `#version 300 es
in vec2 aPosition;
out vec2 vWorld;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform vec2 uOrigin;
uniform vec2 uSize;
void main() {
  vWorld = aPosition * uSize + uOrigin;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(vWorld, 1.0)).xy, 0.0, 1.0);
}`;

// The bands and their pattern belong to a place of the world: fixed to the screen, the floor would boil with every step.
const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
in vec2 vWorld;
out vec4 finalColor;
uniform sampler2D uLight;
uniform vec2 uOrigin;
uniform vec3 uDark;
const float BAYER[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
void main() {
  ivec2 unit = ivec2(floor(vWorld));
  vec3 light = texelFetch(uLight, unit - ivec2(uOrigin), 0).rgb;
  float level = max(light.r, max(light.g, light.b));
  float step4x4 = BAYER[(unit.y & 3) * 4 + (unit.x & 3)] / 16.0 - 0.5;
  float band = level < 0.004 ? 0.0 : floor(level * ${BANDS}.0 + step4x4 * ${DITHER});
  vec3 color = light / max(level, 0.004);
  finalColor = vec4(mix(uDark, color, clamp(band / ${BANDS}.0, 0.0, 1.0)), 1.0);
}`;

/** Whether this card and its driver accept it. Pixi would only say so in the console, and draw nothing. */
function compiles({ gl }: WebGLRenderer, { vertex = '', fragment = '' }: GlProgram): boolean {
  if (!(gl instanceof WebGL2RenderingContext)) return false;
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    // It goes away with the program.
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  const fine = gl.getProgramParameter(program, gl.LINK_STATUS) === true;
  gl.deleteProgram(program);
  return fine;
}

/** What is over the whole floor at night. */
interface Veil {
  /** The part of the world on the screen, from a corner in whole units. */
  draw(shade: Shade, x: number, y: number, width: number, height: number): void;
  /** What gives light by itself without being a round one. */
  shine?(what: Container): void;
}

/** One sprite for each light that is on. */
class Pools {
  private readonly sprites: Sprite[] = [];
  private readonly layer: Container;
  private readonly picture: Texture;

  constructor(layer: Container) {
    this.layer = layer;
    const half = LIGHT_SIZE / 2;
    const picture = raster(LIGHT_SIZE, LIGHT_SIZE, () => [255, 255, 255]);
    const ctx = picture.getContext('2d')!;
    const image = ctx.getImageData(0, 0, LIGHT_SIZE, LIGHT_SIZE);
    for (let i = 0; i < LIGHT_SIZE ** 2; i++) {
      const x = (i % LIGHT_SIZE) + 0.5 - half,
        y = Math.floor(i / LIGHT_SIZE) + 0.5 - half;
      image.data[i * 4 + 3] = Math.max(0, 1 - Math.hypot(x, y) / half) ** 1.25 * 255;
    }
    ctx.putImageData(image, 0, 0);
    this.picture = Texture.from(picture);
  }

  draw({ lights, count }: Shade, part: number): void {
    for (let i = 0; i < count; i++) {
      let s = this.sprites[i];
      if (!s) {
        s = new Sprite(this.picture);
        s.anchor.set(0.5);
        this.layer.addChild(s);
        this.sprites.push(s);
      }
      const lit = lights[i];
      s.visible = true;
      s.position.set(lit.x, lit.y);
      s.scale.set((lit.radius * 2) / LIGHT_SIZE, (lit.radius * 2) / LIGHT_SIZE / SQUASH);
      s.tint = lit.color;
      s.alpha = lit.strength * part;
    }
    for (let i = count; i < this.sprites.length; i++) this.sprites[i].visible = false;
  }
}

/** The lights go to a small picture of one point for each unit of the world, and the floor is multiplied by its bands. */
class LightMap implements Veil {
  private readonly renderer: Renderer;
  private readonly map = RenderTexture.create({ width: 8, height: 8, scaleMode: 'nearest' });
  private readonly lights = new Container();
  private readonly pools = new Pools(this.lights);
  private readonly frame: { container: Container; target: RenderTexture; clear: boolean; clearColor: number[] };
  private readonly uniforms = new UniformGroup({
    uOrigin: { value: new Float32Array(2), type: 'vec2<f32>' },
    uSize: { value: new Float32Array(2), type: 'vec2<f32>' },
    uDark: { value: new Float32Array(3), type: 'vec3<f32>' },
  });

  constructor(renderer: Renderer, layer: Container, glProgram: GlProgram) {
    this.renderer = renderer;
    // Where two lights meet, the strongest: added up, a whole team in one place would turn the night into day.
    this.lights.blendMode = 'max';
    const container = new Container();
    container.addChild(this.lights);
    this.frame = { container, target: this.map, clear: true, clearColor: [0, 0, 0, 1] };
    const geometry = new MeshGeometry({
      positions: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
      uvs: new Float32Array(8),
      indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });
    const shader = new Shader({ glProgram, resources: { night: this.uniforms, uLight: this.map.source } });
    const mesh = new Mesh({ geometry, shader });
    mesh.blendMode = 'multiply';
    layer.addChild(mesh);
  }

  shine(what: Container): void {
    this.lights.addChildAt(what, 0);
  }

  draw(shade: Shade, x: number, y: number, width: number, height: number): void {
    if (this.map.width !== width || this.map.height !== height) this.map.resize(width, height);
    this.lights.position.set(-x, -y);
    this.pools.draw(shade, 1);
    const { uOrigin, uSize, uDark } = this.uniforms.uniforms;
    const { floor } = shade;
    uOrigin[0] = x;
    uOrigin[1] = y;
    uSize[0] = width;
    uSize[1] = height;
    uDark[0] = (floor >> 16) / 255;
    uDark[1] = ((floor >> 8) & 255) / 255;
    uDark[2] = (floor & 255) / 255;
    this.renderer.render(this.frame);
  }
}

/** For a card that does not take the shader: one colour over the floor and soft lights on top. */
class PlainVeil implements Veil {
  private readonly rectangle = new Sprite(Texture.WHITE);
  private readonly pools: Pools;

  constructor(layer: Container) {
    this.rectangle.blendMode = 'multiply';
    const lights = new Container();
    lights.blendMode = 'add';
    this.pools = new Pools(lights);
    layer.addChild(this.rectangle, lights);
  }

  draw(shade: Shade, x: number, y: number, width: number, height: number): void {
    this.rectangle.position.set(x, y);
    this.rectangle.setSize(width, height);
    this.rectangle.tint = shade.floor;
    this.pools.draw(shade, 0.25);
  }
}

/** The night over the floor. By day it is not drawn. */
export class Darkness {
  private readonly layer: Container;
  private readonly veil: Veil;

  constructor(renderer: Renderer, layer: Container) {
    this.layer = layer;
    const program = GlProgram.from({ vertex: VERTEX, fragment: FRAGMENT, name: 'night' });
    this.veil = compiles(renderer as WebGLRenderer, program)
      ? new LightMap(renderer, layer, program)
      : new PlainVeil(layer);
  }

  shine(what: Container): void {
    this.veil.shine?.(what);
  }

  draw(shade: Shade, left: number, top: number, width: number, height: number): void {
    this.layer.visible = shade.dark > 0;
    if (this.layer.visible)
      this.veil.draw(shade, Math.floor(left), Math.floor(top), Math.ceil(width) + 2, Math.ceil(height) + 2);
  }
}
