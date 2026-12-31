import { MeshGeometry, type GlProgram, type Renderer, type WebGLRenderer } from 'pixi.js';

/** Whether this card and its driver accept it. Pixi would only say so in the console, and draw nothing. */
export function compiles(renderer: Renderer, { vertex = '', fragment = '' }: GlProgram): boolean {
  const { gl } = renderer as WebGLRenderer;
  if (!(gl instanceof WebGL2RenderingContext)) return false;
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return false;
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

/** A rectangle of one unit, for whoever says in its shader where it goes. */
export const square = (): MeshGeometry =>
  new MeshGeometry({
    positions: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
    uvs: new Float32Array(8),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  });
