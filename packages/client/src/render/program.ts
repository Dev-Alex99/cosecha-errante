import { MeshGeometry, type GlProgram, type Renderer, type WebGLRenderer } from 'pixi.js';
import { turn } from '../page.ts';

/** The card starts to work on it. Whoever asks how it went waits until it ends. */
function link(gl: WebGL2RenderingContext, { vertex = '', fragment = '' }: GlProgram): WebGLProgram {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    // Only without its context: then it does not link either.
    if (!shader) continue;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    // It goes away with the program.
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  return program;
}

/** Whether this card and its driver accept it. Pixi would only say so in the console, and draw nothing. */
export function compiles(renderer: Renderer, source: GlProgram): boolean {
  const { gl } = renderer as WebGLRenderer;
  if (!(gl instanceof WebGL2RenderingContext)) return false;
  const program = link(gl, source);
  const fine = gl.getProgramParameter(program, gl.LINK_STATUS) === true;
  gl.deleteProgram(program);
  return fine;
}

/**
 * As `compiles`, for what arrives in the middle of a game: the card works on all of them at once, and the page goes on
 * meanwhile. To wait for them one by one stopped it for 75 ms. A card that has lost everything says no to whatever it is
 * asked: then it is asked again when it is back.
 */
export async function compileApart(renderer: Renderer, sources: readonly GlProgram[]): Promise<boolean> {
  const { gl } = renderer as WebGLRenderer;
  if (!(gl instanceof WebGL2RenderingContext)) return false;
  // Without it nobody can know whether they are ready, and the page waits for one of them in each turn.
  const apart = gl.getExtension('KHR_parallel_shader_compile');
  const isReady = (program: WebGLProgram): boolean =>
    !apart || gl.isContextLost() || gl.getProgramParameter(program, apart.COMPLETION_STATUS_KHR) === true;
  for (;;) {
    if (gl.isContextLost())
      await new Promise((resolve) => gl.canvas.addEventListener('webglcontextrestored', resolve, { once: true }));
    let fine = true;
    for (const program of sources.map((source) => link(gl, source))) {
      do await turn();
      while (!isReady(program));
      fine = gl.getProgramParameter(program, gl.LINK_STATUS) === true && fine;
      gl.deleteProgram(program);
    }
    if (!gl.isContextLost()) return fine;
  }
}

/** A rectangle of one unit, for whoever says in its shader where it goes. */
export const square = (): MeshGeometry =>
  new MeshGeometry({
    positions: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
    uvs: new Float32Array(8),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  });
