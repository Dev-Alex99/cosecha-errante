import { createReadStream, statSync } from 'node:fs';
import type { IncomingMessage, OutgoingHttpHeaders, ServerResponse } from 'node:http';
import { extname, join, normalize, relative, sep } from 'node:path';
import { pipeline } from 'node:stream';
import type { Page } from './preview.ts';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.png': 'image/png',
  '.webp': 'image/webp',
  // Only sound comes in this container.
  '.webm': 'audio/webm',
  '.m4a': 'audio/mp4',
};

/** Encodings the build leaves next to a file (scripts/precompress.ts), smallest first. */
const ENCODINGS = [
  ['br', '.br'],
  ['gzip', '.gz'],
] as const;

/** Vite names what it builds after its content: assets/name-12345678.js. Another content is another name. */
const HASHED = new RegExp(`^assets\\${sep}.+-[\\w-]{8}\\.\\w+$`);

/** Null if it is not a file that can be read. The name comes from outside, and a long one or a null byte make `stat` throw. */
function sizeOf(file: string): number | null {
  try {
    const stat = statSync(file);
    return stat.isFile() ? stat.size : null;
  } catch {
    return null;
  }
}

/** How much the browser wants an encoding, from 0 (not at all) to 1. */
function preference(header: string, encoding: string): number {
  const accepted = new Map(
    header.split(',').map((part) => {
      const [name, ...params] = part.split(';').map((text) => text.trim().toLowerCase());
      const q = params.find((param) => param.startsWith('q='));
      return [name, q ? Number(q.slice(2)) || 0 : 1];
    }),
  );
  return accepted.get(encoding) ?? accepted.get('*') ?? 0;
}

/**
 * The first and last byte asked for. Undefined means the whole file, which is also the right answer to several ranges at
 * once and to what is not a range. Null means that the file ends before the range starts.
 */
export function parseRange(header: string | undefined, size: number): [number, number] | null | undefined {
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(header ?? '') ?? [];
  if (!from && !to) return undefined;
  if (!from) return to && Number(to) > 0 && size > 0 ? [Math.max(0, size - Number(to)), size - 1] : null;
  if (to && Number(to) < Number(from)) return undefined;
  return Number(from) < size ? [Number(from), Math.min(to ? Number(to) : Infinity, size - 1)] : null;
}

/**
 * Answers with a file of `dist`, or 404. `path` is the one of the request, already decoded. `page`: what is given instead
 * of index.html, if it is not as it was built.
 */
export function serveFile(
  req: IncomingMessage,
  res: ServerResponse,
  dist: string,
  path: string,
  page: Page | null = null,
): void {
  const file = normalize(join(dist, path === '/' ? 'index.html' : path));
  // Decoding can bring back any `..`, so what counts is where the path ends up. Everything below hangs from this check.
  const size = file.startsWith(dist + sep) ? sizeOf(file) : null;
  if (size === null) {
    res.writeHead(404).end('No encontrado');
    return;
  }
  const headers: OutgoingHttpHeaders = {
    'content-type': MIME[extname(file)] ?? 'application/octet-stream',
    // Not `no-store` for the rest: the browser asks every time anyway, and could not bring back a frozen page.
    'cache-control': HASHED.test(relative(dist, file)) ? 'public, max-age=31536000, immutable' : 'no-cache',
    'x-content-type-options': 'nosniff',
  };
  const send = (
    status: number,
    from: string | Buffer,
    length: number,
    range?: { start: number; end: number },
  ): void => {
    res.writeHead(status, { ...headers, 'content-length': length });
    if (req.method === 'HEAD') res.end();
    else if (typeof from !== 'string') res.end(from);
    // Closes the file if the player leaves halfway, and cuts the answer if the file cannot be read.
    else pipeline(createReadStream(from, range), res, () => {});
  };

  const made = file === join(dist, 'index.html') ? page : null;
  const variants = ENCODINGS.flatMap(([encoding, extension]) => {
    const from = made?.[encoding] ?? file + extension,
      length = typeof from === 'string' ? sizeOf(from) : from.length;
    return length === null ? [] : [{ encoding, from, length }];
  });
  if (variants.length > 0) {
    headers.vary = 'accept-encoding';
    const wanted = String(req.headers['accept-encoding'] ?? '');
    const [best] = variants
      .map((variant) => ({ ...variant, q: preference(wanted, variant.encoding) }))
      .filter(({ q }) => q > 0)
      .toSorted((a, b) => b.q - a.q);
    if (best) headers['content-encoding'] = best.encoding;
    const plain = made?.plain;
    send(200, best?.from ?? plain ?? file, best?.length ?? plain?.length ?? size);
    return;
  }

  // Parts are for sound and pictures, which have no variants: in a compressed file, they would be parts of something else.
  headers['accept-ranges'] = 'bytes';
  // If-Range names a version of the file. None is ever given out, so whatever it names is not this one.
  const range = req.method === 'GET' && !req.headers['if-range'] ? parseRange(req.headers.range, size) : undefined;
  if (range === null) {
    res.writeHead(416, { 'content-range': `bytes */${size}` }).end();
  } else if (range) {
    const [start, end] = range;
    headers['content-range'] = `bytes ${start}-${end}/${size}`;
    send(206, file, end - start + 1, { start, end });
  } else send(200, file, size);
}
