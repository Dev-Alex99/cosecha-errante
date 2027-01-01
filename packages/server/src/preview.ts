import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';

// What a chat shows of a link to the game. It asks for the page, and looks for it in its head: it neither runs the game
// nor knows from where a relative address starts. Only the server knows in which site it is, because somebody tells it.

/** In packages/client/public/. */
const PICTURE = { file: 'preview.png', width: 1200, height: 630 };
const ALT = 'Una bestia enorme camina con un huerto en el lomo. Debajo, el nombre del juego: Cosecha Errante.';

/** Empty if nobody has said it. Throws if it is not the origin of a site with HTTPS, as chats ask for. */
export function parseSite(text: string): string {
  const site = text.trim();
  // An address may have a quote in its name, and this goes inside an attribute.
  if (site && (!/^https:\/\/[^*"&]+$/.test(site) || !URL.canParse(site) || new URL(site).origin !== site))
    throw new Error(
      `"${site}" in PUBLIC_ORIGIN is not the origin of a site: write it like https://example.com, without a path or a final slash`,
    );
  return site;
}

/**
 * The tags go with the title and the description that the page already has. Null if it does not have them: a chat shows a
 * broken preview worse than none.
 */
export function withPreview(page: string, site: string): string | null {
  const title = /<title>([^<]+)<\/title>/.exec(page)?.[1],
    description = /<meta\s+name="description"\s+content="([^"]+)"/.exec(page)?.[1];
  if (!title || !description || !page.includes('</head>')) return null;
  // Without `og:url`: an invitation has its room in the address, and a chat that believed it would lead to the menu.
  const tags = Object.entries({
    'og:type': 'website',
    'og:locale': 'es',
    'og:title': title,
    'og:description': description,
    'og:image': `${site}/${PICTURE.file}`,
    'og:image:width': PICTURE.width,
    'og:image:height': PICTURE.height,
    'og:image:alt': ALT,
  }).map(([name, content]) => `<meta property="${name}" content="${content}" />`);
  tags.push('<meta name="twitter:card" content="summary_large_image" />');
  return page.replace('</head>', () => `${tags.join('')}</head>`);
}

/** The page of the game, whole and in each encoding. */
export interface Page {
  plain: Buffer;
  br: Buffer;
  gzip: Buffer;
}

/** The page of that build with its preview, or null if it has to be given as it is. */
export function pageOf(dist: string, site: string): Page | null {
  const index = join(dist, 'index.html');
  // Without a build there is no page either, and who asks for it is told so.
  if (!site || !existsSync(index) || !existsSync(join(dist, PICTURE.file))) return null;
  const text = withPreview(readFileSync(index, 'utf8'), site);
  if (text === null) return null;
  const plain = Buffer.from(text);
  return { plain, br: brotliCompressSync(plain), gzip: gzipSync(plain) };
}
