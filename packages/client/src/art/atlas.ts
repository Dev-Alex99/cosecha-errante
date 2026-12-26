import { Rectangle, Texture } from 'pixi.js';
import { ground, head, hide, shell } from './beast.ts';
import { DIGITS, DRAWINGS, PLAYER_COLORS, PLAYER_SHADES, type Drawing } from './drawings.ts';
import { canvas, paint, radial, type Img } from './paint.ts';

/** Those drawn by hand, and those that code makes below. */
export type SpriteName =
  | Exclude<keyof typeof DRAWINGS, 'player'>
  | 'soilWet'
  | 'px'
  | 'glow'
  | 'shadow'
  | 'ring'
  | `player${number}`
  | `d${number}`;

export interface Assets {
  sprite(name: SpriteName): Texture;
  image(name: SpriteName): HTMLCanvasElement;
  shell: Texture;
  head: Texture;
  leg: Texture;
  ground: Texture;
}

function texture(c: HTMLCanvasElement): Texture {
  const t = Texture.from(c);
  t.source.scaleMode = 'nearest';
  return t;
}

/**
 * Todo el arte se genera al arrancar: cero descargas y un único atlas,
 * así la GPU dibuja casi todas las entidades en un solo lote.
 */
export function buildAssets(): Assets {
  const images = new Map<string, Img>();
  for (const [name, art] of Object.entries<Drawing>(DRAWINGS)) if (name !== 'player') images.set(name, paint(art));
  PLAYER_COLORS.forEach((c, i) => images.set(`player${i}`, paint(DRAWINGS.player, { c, C: PLAYER_SHADES[i] })));
  DIGITS.forEach((d, i) =>
    images.set(
      `d${i}`,
      paint({
        rows: [0, 3, 6, 9, 12].map((o) =>
          d
            .slice(o, o + 3)
            .replaceAll('0', '.')
            .replaceAll('1', 'w'),
        ),
      }),
    ),
  );
  images.set('soilWet', paint(DRAWINGS.soilDry, { d: '#553428', D: '#3c2420', n: '#6b4433' }));

  const [px, pg] = canvas(4, 4);
  pg.fillStyle = '#fff';
  pg.fillRect(0, 0, 4, 4);
  images.set('px', px);
  images.set(
    'glow',
    radial(128, [
      [0, 'rgba(255,255,255,.9)'],
      [0.35, 'rgba(255,255,255,.35)'],
      [1, 'rgba(255,255,255,0)'],
    ]),
  );
  const [sh, sg] = canvas(20, 9);
  sg.fillStyle = '#150f1f';
  sg.beginPath();
  sg.ellipse(10, 4.5, 9.5, 4, 0, 0, 7);
  sg.fill();
  images.set('shadow', sh);
  const [ring, rg] = canvas(100, 100);
  rg.strokeStyle = '#fff';
  rg.lineWidth = 3;
  rg.beginPath();
  rg.arc(50, 50, 48, 0, 7);
  rg.stroke();
  images.set('ring', ring);

  // Empaquetado por estantes en un atlas de 512x512.
  const [atlas, g] = canvas(512, 512);
  const frames = new Map<string, Rectangle>();
  let x = 1,
    y = 1,
    row = 0;
  for (const [name, img] of [...images].sort((a, b) => b[1].height - a[1].height)) {
    if (x + img.width + 1 > 512) {
      x = 1;
      y += row + 1;
      row = 0;
    }
    if (y + img.height > 512) throw new Error('El atlas se quedó pequeño');
    g.drawImage(img, x, y);
    frames.set(name, new Rectangle(x, y, img.width, img.height));
    x += img.width + 1;
    row = Math.max(row, img.height);
  }
  const { source } = texture(atlas);
  const textures = new Map([...frames].map(([n, frame]) => [n, new Texture({ source, frame })]));

  return {
    sprite: (n) => {
      const t = textures.get(n);
      if (!t) throw new Error(`Falta el sprite ${n}`);
      return t;
    },
    image: (n) => images.get(n)!,
    shell: texture(shell()),
    head: texture(head()),
    leg: texture(hide(92, 74)),
    ground: texture(ground()),
  };
}
