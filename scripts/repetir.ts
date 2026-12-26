// `pnpm repetir`: plays recorded games again, or compares two versions of the code with them.
import { repetir } from './repetir/run.ts';

const { ok, text } = await repetir(process.argv.slice(2));
console.log(text);
process.exitCode = ok ? 0 : 1;
