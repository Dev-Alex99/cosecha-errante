// Carga el código del juego. CE=<raíz del repo>; por defecto, el repo real (solo lectura).
import { pathToFileURL } from 'node:url';
export const ROOT = process.env.CE ?? new URL('../../..', import.meta.url).pathname.replace(/\/$/, '');
export const load = (p) => import(pathToFileURL(`${ROOT}/${p}`).href);
export const S = await load('packages/shared/src/index.ts');
export const input = (o = {}) => ({ seq: 1, mx: 0, my: 0, ax: 100, ay: 0, buttons: 0, crop: 0, ...o });
