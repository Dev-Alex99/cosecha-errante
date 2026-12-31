import { randomInt } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { open, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { readSaved, type Saved } from '@ce/shared';
import type { Log } from './log.ts';

/**
 * How long a village waits for its group. Each time that somebody opens it, it starts again. `docs/PUBLICAR.md` says it, and
 * the players read it.
 */
export const FORGOTTEN_AFTER_MS = 365 * 24 * 3600 * 1000;
/** Villages in the folder: some 80 MB in the worst case. */
const MOST = 20_000;
/** The biggest journey takes some 3 kB. What is bigger was not written here. */
const MOST_BYTES = 16_384;

/** The same letters as the codes of the rooms. With 8 there are 10^12: see `WRONG_CODES` for what guessing one takes. */
export const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE = new RegExp(`^[${CODE_CHARS}]{8}$`);
/** What somebody wrote or pasted: with a dash in the middle, with spaces or in small letters. */
export const villageCode = (raw: string): string | null => {
  const code = raw.slice(0, 40).toUpperCase().replace(/[\s-]/g, '');
  return CODE.test(code) ? code : null;
};

/** Only files that this module names: the folder may be shared with others. */
const FILE = new RegExp(`^([${CODE_CHARS}]{8})\\.json$`),
  /** Of a process that ended halfway through. */
  HALF = new RegExp(`^[${CODE_CHARS}]{8}\\.json\\.new$`);

export interface Villages {
  /** False if nothing is kept, and then nobody expects it to be. */
  readonly keeps: boolean;
  /** A code for a village that has none, which keeps its place. Null if no more can be kept. */
  found(): string | null;
  /** `away`: this server keeps none now, and that says nothing of whether there is one with that code. */
  read(code: string): Saved | 'missing' | 'strange' | 'away';
  /** `done` says whether it is on the disk, each time that it is tried. If it is not, it is tried again later. */
  write(code: string, saved: Saved, done: (kept: boolean) => void): void;
  /** Tries again what could not be written, and forgets what nobody has opened for a long time. */
  sweep(): void;
  /** Resolves when nothing is being written. */
  settled(): Promise<void>;
}

/** Everything works the same without a folder, but the villages last as long as their rooms. */
export const NO_VILLAGES: Villages = {
  keeps: false,
  found: () => null,
  read: () => 'away',
  write: () => undefined,
  sweep: () => undefined,
  settled: () => Promise.resolve(),
};

interface Pending {
  saved: Saved;
  done: (kept: boolean) => void;
}

/**
 * A file for each village. Whatever happens in the middle of a write, there is always a whole one: the new one is written
 * apart, and takes the place of the other once it is on the disk.
 */
class Folder implements Villages {
  readonly keeps = true;
  /** Those there are, and those that will be. */
  private readonly codes: Set<string>;
  /** The last thing that each one has to write. */
  private readonly pending = new Map<string, Pending>();
  private readonly writing = new Map<string, Promise<void>>();
  private lookedAt: number;
  private readonly dir: string;
  private readonly log: Log;
  private readonly now: () => number;
  private readonly most: number;

  constructor(dir: string, log: Log, now: () => number, most: number) {
    this.dir = dir;
    this.log = log;
    this.now = now;
    this.most = most;
    this.lookedAt = now();
    mkdirSync(dir, { recursive: true });
    // Reading what there is does not say whether anything can be written, and nobody would know until the first village.
    const probe = join(dir, 'probe.new');
    writeFileSync(probe, '');
    rmSync(probe);
    const names = readdirSync(dir);
    for (const name of names) if (HALF.test(name)) rmSync(join(dir, name), { force: true });
    this.codes = new Set(names.flatMap((name) => FILE.exec(name)?.[1] ?? []));
    this.forget();
  }

  found(): string | null {
    if (this.codes.size >= this.most) return null;
    for (;;) {
      const code = Array.from({ length: 8 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
      if (this.codes.has(code)) continue;
      this.codes.add(code);
      return code;
    }
  }

  read(code: string): Saved | 'missing' | 'strange' {
    const pending = this.pending.get(code);
    // Whoever reads it goes on with it, and what waits has to be written as it was.
    if (pending) return structuredClone(pending.saved);
    if (!this.codes.has(code)) return 'missing';
    const path = this.pathOf(code);
    try {
      if (statSync(path).size > MOST_BYTES) throw new Error('it is too big');
      const saved = readSaved(JSON.parse(readFileSync(path, 'utf8')));
      if (!saved) throw new Error('it is not a village that this version understands');
      const now = this.now() / 1000;
      // So that it is not forgotten while they use it.
      utimesSync(path, now, now);
      return saved;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        this.codes.delete(code);
        return 'missing';
      }
      // The code is a key: it is not written in the log whole.
      this.log({ event: 'error', message: `the village ${code.slice(0, 2)}… cannot be read: ${reasonOf(error)}` });
      return 'strange';
    }
  }

  write(code: string, saved: Saved, done: (kept: boolean) => void): void {
    this.codes.add(code);
    this.pending.set(code, { saved, done });
    this.start(code);
  }

  sweep(): void {
    for (const code of this.pending.keys()) this.start(code);
    if (this.now() - this.lookedAt >= LOOK_EVERY_MS) this.forget();
  }

  async settled(): Promise<void> {
    while (this.writing.size > 0) await Promise.all(this.writing.values());
  }

  private pathOf(code: string): string {
    return join(this.dir, `${code}.json`);
  }

  /** One at a time for each village: what comes meanwhile waits, and only the last thing is written. */
  private start(code: string): void {
    if (this.writing.has(code)) return;
    const work = this.writeOut(code).finally(() => this.writing.delete(code));
    this.writing.set(code, work);
  }

  private async writeOut(code: string): Promise<void> {
    for (let one = this.pending.get(code); one; one = this.pending.get(code)) {
      const kept = await this.writeFile(code, one.saved);
      const isLast = this.pending.get(code) === one;
      if (kept && isLast) this.pending.delete(code);
      one.done(kept);
      if (!kept) return;
    }
  }

  private async writeFile(code: string, saved: Saved): Promise<boolean> {
    const path = this.pathOf(code),
      half = `${path}.new`;
    try {
      const file = await open(half, 'w', 0o600);
      try {
        await file.writeFile(JSON.stringify(saved));
        await file.sync();
      } finally {
        await file.close();
      }
      await rename(half, path);
      return true;
    } catch (error) {
      this.log({ event: 'error', message: `a village was not written: ${reasonOf(error)}` });
      await rm(half, { force: true }).catch(() => undefined);
      return false;
    }
  }

  private forget(): void {
    this.lookedAt = this.now();
    for (const code of this.codes) {
      if (this.pending.has(code)) continue;
      try {
        if (this.now() - statSync(this.pathOf(code)).mtimeMs < FORGOTTEN_AFTER_MS) continue;
        rmSync(this.pathOf(code));
      } catch {
        // It is not there: its room ended before it had anything to write.
      }
      this.codes.delete(code);
    }
  }
}
const LOOK_EVERY_MS = 24 * 3600 * 1000;
/** Those of the system name the file, which is the code of the village: whoever has it can come in. */
function reasonOf(error: unknown): string {
  const { code, syscall, message } = error as NodeJS.ErrnoException;
  return code ? `${code} (${syscall})` : message;
}

/** Those of that folder. If it is empty or nothing can be written in it, none is kept, and the log says so. */
export function villagesIn(dir: string, log: Log, now: () => number = Date.now, most = MOST): Villages {
  if (!dir) return NO_VILLAGES;
  try {
    return new Folder(dir, log, now, most);
  } catch (error) {
    log({ event: 'warning', message: `no village is kept, because VILLAGES_DIR cannot be used: ${reasonOf(error)}` });
    return NO_VILLAGES;
  }
}
/** Nothing worth keeping: whoever plays again starts the same. */
export const isEmpty = ({ village, journey }: Saved): boolean =>
  journey === null && village.relics.length === 0 && Object.keys(village.works).length === 0;
