import { execFileSync, type StdioOptions } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { RUINS, isVillage, readSaved, type Recording } from '@ce/shared';
import type { Log } from './log.ts';

/** Saves the game of a room that failed. Returns the path of the file, or undefined if there is none. */
export type SaveRecording = (recording: Recording | null) => string | undefined;

/** A recording in a file: JSON, with the version of the code that played it and the calls in base64. */
export interface RecordingFile {
  /** Commit, with `-dirty` if the code had changes, or `unknown`. */
  code: string;
  recording: Recording;
}

/** A room that always fails must not fill the disk: beyond this, each new file replaces the oldest one. */
const MAX_FILES = 50;
/** Only files this module names: the folder may be shared with others. The date comes first, so they sort by age. */
const FILE = /^\d{4}-\d\d-\d\dT[\w-]+\.json$/;

/** The commit of this copy of the code. Without git, a deployment can say it in CODE_VERSION. */
export function codeVersion(): string {
  if (process.env.CODE_VERSION) return process.env.CODE_VERSION;
  try {
    const args = ['describe', '--always', '--dirty', '--abbrev=40', '--exclude=*'];
    const stdio: StdioOptions = ['ignore', 'pipe', 'ignore'];
    return execFileSync('git', args, { cwd: import.meta.dirname, encoding: 'utf8', stdio }).trim();
  } catch {
    return 'unknown';
  }
}

export function writeRecording(path: string, { code, recording }: RecordingFile): void {
  const calls = Buffer.from(recording.calls).toString('base64');
  writeFileSync(path, JSON.stringify({ ...recording, code, calls }));
}

/** Files come from other machines: throws unless this one has every field a recording needs. */
export function readRecording(path: string): RecordingFile {
  const raw: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (typeof raw !== 'object' || raw === null) throw new Error('it is not a recording');
  const { format, seed, tick, snapshotEvery, complete, code, calls, village, journey } = raw as Record<string, unknown>;
  const whole = (n: unknown, min: number): n is number => Number.isInteger(n) && (n as number) >= min;
  if (!whole(format, 1) || !whole(seed, 0) || !whole(tick, 0) || !whole(snapshotEvery, 1))
    throw new Error('it is not a recording');
  if (typeof complete !== 'boolean' || typeof code !== 'string' || typeof calls !== 'string')
    throw new Error('it is not a recording');
  if (village !== undefined && !isVillage(village)) throw new Error('it is not a recording');
  const saved = journey === undefined ? null : readSaved({ v: 1, village: RUINS, journey });
  if (journey !== undefined && !saved?.journey) throw new Error('it is not a recording');
  const recording = {
    format,
    seed,
    tick,
    snapshotEvery,
    complete,
    ...(village && { village }),
    ...(saved?.journey && { journey: saved.journey }),
    calls: new Uint8Array(Buffer.from(calls, 'base64')),
  };
  return { code, recording };
}

/** It never throws: a full disk must not get in the way of closing the room. */
export function recordingSaver(dir: string, code: string, log: Log): SaveRecording {
  let saved = 0;
  return (recording) => {
    if (!recording) return undefined;
    try {
      mkdirSync(dir, { recursive: true });
      const old = readdirSync(dir).filter((name) => FILE.test(name));
      for (const name of old.toSorted().slice(0, Math.max(0, old.length + 1 - MAX_FILES))) rmSync(join(dir, name));
      const date = new Date().toISOString().replace(/[:.]/g, '-');
      const path = join(dir, `${date}-${process.pid}-${++saved}.json`);
      writeRecording(path, { code, recording });
      return path;
    } catch (error) {
      log({ event: 'error', message: `the recording was not saved: ${String(error)}` });
      return undefined;
    }
  };
}
