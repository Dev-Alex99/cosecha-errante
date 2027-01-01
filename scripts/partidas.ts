// What each machine of .github/workflows/partidas.yml runs: see runOrder.
import { runOrder } from './share/order.ts';

await runOrder(['equilibrio', 'objetivos']);
