// What each machine of .github/workflows/comparar.yml runs: see runOrder.
import { runOrder } from './share/order.ts';

await runOrder(['ver', 'repetir']);
