import type { BiomeId } from '@ce/shared';
import { ANNEX, TILE } from '../art/biomes/places.ts';
import { LIP, SHELL_H, SHELL_W, TREADS } from '../art/land.ts';
import type { BiomeCard, Surfaces } from '../entities/biomes/biome.ts';

// The programs of what covers whole surfaces, put together from what each biome says of itself. They know two biomes at
// once and where the border between them is. A number less than 0 is the meadow: there they draw nothing, and what was
// under them is seen.

export const VERTEX = `#version 300 es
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

/** How far from its line the border can be seen on the land, and on the shell, where it takes longer. */
export const RAGGED = { land: 145, shell: 210, late: 90, forest: 34 } as const;

const COMMON = `#version 300 es
precision highp float;
precision highp int;
in vec2 vWorld;
out vec4 finalColor;
uniform sampler2D uClouds;
// How much land has gone by, where the border is, the seconds and how dark it is.
uniform vec4 uNow;
uniform ivec2 uKinds;
// How far the forest has got over the shell, or 0. While it is there, it is the second of the two.
uniform vec2 uForest;
// How much of the wind is left: 1, or 0 for whoever asked for less motion.
uniform float uWind;
#define uScroll uNow.x
#define uBorder uNow.y
#define uTime uNow.z
#define uDark uNow.w
// Three sizes of cloud, from the largest, which repeat every 256 units.
vec4 cloud(vec2 at) { return texelFetch(uClouds, ivec2(floor(at)) & 255, 0); }
// Which of the two there is at that point of the land. The border goes with the land, and it is as ragged as it.
bool beyond(vec2 land) {
  float far = land.x - uScroll - uBorder;
  if (abs(far) > ${RAGGED.land}.0) return far > 0.0;
  return far + (cloud(land * 0.5).r - 0.5) * 190.0 + (cloud(land).g - 0.5) * 70.0 + (cloud(land).b - 0.5) * 26.0 > 0.0;
}
// The outline of the shell with its side.
bool under(vec2 at) {
  vec2 a = at / vec2(${SHELL_W / 2}.0, ${(SHELL_H - LIP) / 2}.0);
  vec2 b = (at - vec2(0.0, ${LIP}.0)) / vec2(${SHELL_W / 2}.0, ${(SHELL_H - LIP) / 2}.0);
  return dot(a, a) < 1.0 || (at.y > 0.0 && dot(b, b) < 1.0);
}
// How far inside that forest a point of the shell is.
float grown() {
  vec2 at = floor(vWorld);
  return uForest.x - length(at) + (cloud(at * 0.7).r * 0.55 + cloud(at).g * 0.45 - 0.5) * ${RAGGED.forest * 2}.0;
}
// How far inside a patch of something that passes that point is: less than 0 out of it. \`gone\` says how far it has got,
// and \`much\`, which part of the floor it takes. It is not always there: it comes and goes with the land.
float drift(float gone, float much, vec2 size) {
  vec2 at = floor(vWorld + vec2(gone, 0.0));
  float n = cloud(at * size).r * 0.62 + cloud(at * size * 1.7 + 90.0).g * 0.38;
  return n - 1.0 + much + (cloud(vec2(gone * 0.11, vWorld.y * 0.12)).r - 0.5) * 0.5;
}
// Two numbers of the land in one: how deep it is, or -1, and how much of what burns reaches it.
vec2 more(float a) {
  float n = floor(a * 255.0 + 0.5);
  return n < 128.0 ? vec2(-1.0, n / 127.0) : vec2((n - 128.0) / 127.0, 1.0);
}
`;

/** Where a point of the world is in the picture of the shell. */
const ON_SHELL = `ivec2(floor(vWorld)) + ivec2(${SHELL_W / 2}, ${(SHELL_H - LIP) / 2})`;
const { beds } = ANNEX;
const PATHS = `
uniform vec4 uTrodden;
// The shell, with the paths that are open.
vec4 onShell(sampler2D picture, ivec2 at) {
  ivec2 on = ivec2(floor(vWorld)) - ivec2(${beds.x}, ${beds.y});
  if (on.x >= 0 && on.y >= 0 && on.x < ${beds.width} && on.y < ${beds.height}) {
    vec4 path = texelFetch(picture, on + ivec2(${beds.at.x}, ${beds.at.y}), 0);
    int tread = int(path.a * 255.0 + 0.5) - 1;
    if (tread >= 0 && float(tread % ${TREADS}) < uTrodden[tread / ${TREADS}]) return vec4(path.rgb, 1.0);
  }
  return texelFetch(picture, at, 0);
}
`;

type Cards = Readonly<Record<BiomeId, BiomeCard>>;
/** One function for each biome, and another one that chooses. `rest`: what there is where none of them is. */
function choice(cards: Cards, part: keyof Surfaces, type: string, params: string, rest: string): string {
  const all = Object.entries(cards),
    names = params
      .split(', ')
      .map((one) => one.split(' ')[1])
      .join(', ');
  const functions = all.map(([id, { surfaces }]) => `${type} ${part}${id}(${params}) {${surfaces[part]}\n}`);
  const cases = all.map(([id]) => `  if (kind == ${id}) return ${part}${id}(${names});`);
  return `${functions.join('\n')}\n${type} ${part}Of(int kind, ${params}) {\n${cases.join('\n')}\n  return ${rest};\n}\n`;
}
const sharedOf = (cards: Cards): string =>
  Object.values(cards)
    .map(({ surfaces }) => surfaces.common ?? '')
    .join('\n');

const land = (cards: Cards): string => `${COMMON}
uniform sampler2D uLandA;
uniform sampler2D uLandB;
${choice(cards, 'liquid', 'vec3', 'vec2 land, float deep', 'vec3(0.0)')}
void main() {
  vec2 land = floor(vWorld + vec2(uScroll, 0.0));
  bool next = beyond(land);
  int kind = next ? uKinds.y : uKinds.x;
  // The shell covers it.
  if (kind < 0 || under(vWorld * 1.03)) discard;
  ivec2 at = ivec2(land) & ${TILE - 1};
  vec4 own = next ? texelFetch(uLandB, at, 0) : texelFetch(uLandA, at, 0);
  float deep = more(own.a).x;
  vec3 color = deep < 0.0 ? own.rgb : liquidOf(kind, land, deep);
  // Where one ends, the other one starts with a line of shade.
  if (next && !beyond(land + vec2(0.0, 2.0))) color *= vec3(0.72, 0.68, 0.8);
  finalColor = vec4(color, 1.0);
}`;

const shell = (cards: Cards): string => `${COMMON}${PATHS}${sharedOf(cards)}
uniform sampler2D uShellA;
uniform sampler2D uShellB;
${choice(cards, 'shell', 'vec3', 'vec3 color, vec2 at', 'color')}
void main() {
  ivec2 at = ${ON_SHELL};
  // What settles on it comes from ahead as well, and takes longer.
  float far = vWorld.x - uBorder - ${RAGGED.late}.0;
  if (abs(far) < ${RAGGED.shell}.0)
    far += (cloud(vec2(at) * 0.7).r * 0.55 + cloud(vec2(at)).g * 0.3 + cloud(vec2(at)).b * 0.15 - 0.5) * ${RAGGED.shell * 2}.0;
  if (uForest.x > 0.0) far = grown();
  int kind = far > 0.0 ? uKinds.y : uKinds.x;
  if (kind < 0) discard;
  vec4 color = far > 0.0 ? onShell(uShellB, at) : onShell(uShellA, at);
  if (color.a < 0.5) discard;
  vec3 seen = shellOf(kind, color.rgb, vec2(at));
  // Where it has just come out it is brighter.
  if (uForest.x > 0.0 && far > 0.0 && far < 30.0) seen = mix(vec3(0.93, 0.95, 0.55), seen, 0.45 + floor(far / 10.0) * 0.18);
  finalColor = vec4(seen, 1.0);
}`;

const veil = (cards: Cards): string => `${COMMON}${sharedOf(cards)}
${choice(cards, 'veil', 'vec4', 'vec2 land, bool over', 'vec4(0.0)')}
void main() {
  vec2 land = floor(vWorld + vec2(uScroll, 0.0));
  bool over = under(vWorld);
  bool next = over && uForest.x > 0.0 ? grown() > 0.0 : uForest.x == 0.0 && beyond(land);
  finalColor = veilOf(next ? uKinds.y : uKinds.x, land, over);
  if (finalColor.a == 0.0) discard;
}`;

const glow = (cards: Cards): string => `${COMMON}${PATHS}${sharedOf(cards)}
uniform sampler2D uLandA;
uniform sampler2D uLandB;
uniform sampler2D uShellA;
uniform sampler2D uShellB;
${choice(cards, 'glow', 'vec3', 'vec2 land, float deep, float glow, bool over, vec4 own', 'vec3(0.0)')}
void main() {
  vec2 land = floor(vWorld + vec2(uScroll, 0.0));
  bool over = under(vWorld);
  bool next = over && uForest.x > 0.0 ? grown() > 0.0 : uForest.x == 0.0 && beyond(land);
  ivec2 at = ivec2(land) & ${TILE - 1}, on = ${ON_SHELL};
  vec2 there = more((next ? texelFetch(uLandB, at, 0) : texelFetch(uLandA, at, 0)).a);
  vec4 own = !over ? vec4(0.0) : next ? onShell(uShellB, on) : onShell(uShellA, on);
  finalColor = vec4(glowOf(next ? uKinds.y : uKinds.x, land, there.x, there.y, over, own) * uDark, 1.0);
}`;

/** The land, the shell over it, what passes over both and the light that they give. */
export const PROGRAMS = { land, shell, veil, glow } as const;
export type Surface = keyof typeof PROGRAMS;
