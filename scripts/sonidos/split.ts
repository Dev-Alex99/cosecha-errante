import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, parse } from 'node:path';
import type { Format, Part } from '../../packages/client/src/sound/sounds.ts';
import { RATE } from './measure.ts';

// Cuts a loop into parts that are decoded by themselves. The packets go from one file to the other as they are: nothing
// is compressed again, and what is heard is the same.

/**
 * How long each part lasts, more or less, in seconds. Shorter takes less memory; longer, less to download: each cut adds
 * between 1 and 2 kB. With this one, those of 48 s come in 9 and those of 40 s in 8.
 */
const PART = 5.2;
/**
 * What goes along at each side, in seconds. Before: the decoder needs it to reach the wave it would give with the whole
 * file, and there each part fades in. After: some browsers drop the first milliseconds, and the end would come early.
 */
const BEFORE = 0.16,
  AFTER = 0.03;

/** Samples in each packet, and those that are only there to start the decoder and that it does not give back. */
const PACKETS: Readonly<Record<Format, { size: number; dropped: number }>> = {
  webm: { size: 960, dropped: 0 },
  // Without the list that says what to drop, which not every browser reads, they come back as silence.
  m4a: { size: 1024, dropped: 1024 },
};

const isFormat = (name: string): name is Format => name in PACKETS;

export interface Split {
  bytes: Buffer;
  parts: Part[];
}

/** `from` and `to`: what repeats, in seconds of the file. It needs at least `BEFORE` and `AFTER` more, or all there is. */
export function split(file: string, from: number, to: number): Split {
  const format = parse(file).ext.slice(1);
  if (!isFormat(format)) throw new Error(`${file}: tiene que ser .webm (Opus) o .m4a (AAC)`);
  const { size, dropped } = PACKETS[format];
  const count = Math.max(1, Math.round((to - from) / PART)),
    step = (to - from) / count;
  const dir = mkdtempSync(join(tmpdir(), 'partir-'));
  try {
    const pieces = Array.from({ length: count }, (_, i): { bytes: Buffer; lead: number } => {
      const start = from + i * step;
      const packetAt = (seconds: number): number => (seconds * RATE + dropped) / size;
      const first = Math.max(0, Math.floor(packetAt(start - BEFORE))),
        end = Math.ceil(packetAt(start + step + AFTER));
      const out = join(dir, `${i}.${format}`);
      const copy = ['-v', 'error', '-i', file, '-c', 'copy', '-map_metadata', '-1', '-fflags', '+bitexact'];
      const range = `noise=drop='lt(n,${first})+gte(n,${end})',setts=ts=TS-STARTPTS`;
      const whole = format === 'm4a' ? ['-use_editlist', '0'] : [];
      execFileSync('ffmpeg', [...copy, '-bsf:a', range, ...whole, out]);
      return { bytes: readFileSync(out), lead: start - (first * size - dropped) / RATE };
    });
    return {
      bytes: Buffer.concat(pieces.map(({ bytes }) => bytes)),
      parts: pieces.map(({ bytes, lead }) => [bytes.length, Math.round(lead * 1e6) / 1e6]),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
