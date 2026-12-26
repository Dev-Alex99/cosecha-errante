import { randomUUID } from 'node:crypto';
import { Session } from 'node:inspector/promises';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { afterAll, expect } from 'vitest';
import { folderOf } from './folder.ts';

// Runs before each test file, in its process, and writes down which code the file goes through.
const folder = folderOf(process.env.ROMPER_COVERAGE!, expect.getState().testPath!);
// The processes the tests start write theirs by themselves, in the same format.
process.env.NODE_V8_COVERAGE = folder;

const session = new Session();
session.connect();
await session.post('Profiler.enable');
await session.post('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
afterAll(async () => {
  writeFileSync(
    join(folder, `${randomUUID()}.json`),
    JSON.stringify(await session.post('Profiler.takePreciseCoverage')),
  );
});
