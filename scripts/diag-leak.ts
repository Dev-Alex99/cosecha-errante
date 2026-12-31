import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { SOFTWARE_GPU, openBrowser } from './ver/browser.ts';
import { buildClient } from './ver/run.ts';
import { medir } from './medir/run.ts';
const LEAKS: Record<string, string> = {
  nada: '',
  objetos: 'for (let i = 0; i < 71; i++) kept.push({ a: i, b: i, c: i, d: i })',
  listas: 'kept.push(Array.from({ length: 500 }, (_, i) => i))',
  textos: 'kept.push((Math.random() + "x".repeat(2000)).split("").join(""))',
  buferes: 'kept.push(new Uint8Array(2048))',
  numeros: 'for (let i = 0; i < 500; i++) kept.push(i)',
};
const [gpu, ...kinds] = process.argv.slice(2);
mkdirSync('.verify/w', { recursive: true });
const path = `${process.cwd()}/${mkdtempSync('.verify/w/l-')}`;
await buildClient(`${path}/cliente`);
for (const [i, kind] of kinds.entries()) {
  const { verdicts } = await medir(true, {
    work: `${path}/m${i}`,
    dist: `${path}/cliente`,
    spoil: (dist) => {
      const f = `${dist}/index.html`;
      writeFileSync(
        f,
        readFileSync(f, 'utf8').replace(
          '</head>',
          `<script>window.kept=[];addEventListener('click',(e)=>{if(e.target.id==='go'){const {kept}=window;${LEAKS[kind]}}},true)</script></head>`,
        ),
      );
      for (const x of ['.br', '.gz']) rmSync(f + x, { force: true });
    },
    ...(gpu === 'sw'
      ? {
          open: () =>
            openBrowser(
              { browser: 'chrome', size: { width: 1280, height: 720 } } as never,
              `${path}/c${i}`,
              SOFTWARE_GPU,
            ),
        }
      : {}),
  });
  const v = verdicts.find((x) => x.name === 'leakedMemory')!;
  console.log(gpu, kind.padEnd(8), v.value.toFixed(2), 'kB ·', v.note);
}
process.exit(0);
