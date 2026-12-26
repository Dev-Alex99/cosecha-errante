import { mkdirSync } from 'node:fs';
import { basename, join } from 'node:path';

/** Where the coverage of one test file goes. Names of test files repeat between packages. */
export function folderOf(coverage: string, testFile: string): string {
  const folder = join(coverage, encodeURIComponent(testFile.replace(/^.*\/(?=(?:packages|scripts)\/)/, '')));
  mkdirSync(folder, { recursive: true });
  return folder;
}

export const testOf = (folder: string): string => decodeURIComponent(basename(folder));
