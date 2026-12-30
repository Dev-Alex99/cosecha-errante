# La Reina del nido (issue #100)

Cómo es hoy está en [el diseño](../../docs/DISENO.md#la-reina-del-nido). Aquí, qué se midió y qué se descartó.

- 2026-12-30, **su muerte es el amanecer.** El final del #150 (la luz que barre el caparazón) no se rehízo: la Reina para el reloj al final de la noche y, al caer, lo suelta. Muere ella primero, y la luz llega a los demás medio segundo después.
- **Sin esconderse caía de una descarga.** Cuatro personas con el almacén lleno la mataban antes de que comiera la primera planta. Con cada cuarto de vida se esconde y ningún golpe se salta ese límite: así la pelea dura más de 20 s con cualquier número de jugadores.
- **Las plantas despiertas no la tocaban.** Iban a por las personas, y le quitaban casi nada, como a los parásitos. Ahora la prefieren a 200 px: de un 10 a un 14% de su vida en la alta, y hasta un 21% con quien no cosecha esa noche.
- **Una sola calabaza la mataba** cuando ya solo iba a por el corazón: 14 golpes de 43 sin respuesta, y `ignoraReina` ganaba 1 de cada 100. Desde entonces se para a golpear a las plantas también en ese momento, y no gana ninguna de 200. Subirle la vida, el mordisco o dejar que se curara en el corazón lo bajaban, pero no a cero.
- **Su mordisco no se reparte.** El reparto (`BEAST.bittenByTeam`) existe porque con más gente hay más parásitos; de ella hay una. Repartido, con cuatro mordía 2,5 cada dos segundos y dejarla allí salía gratis.
- **La alta se juega contra muchos a la vez,** y un disparo da a varios: la misma vida en un solo cuerpo cuesta más. Con cuatro, `adaptativa` gastaba en ella la munición que faltaba para la horda y bajaba a 50%. De ahí `LAST_NIGHT.toughness` (× 1,7 / 0,9 / 1 / 0,6 en la alta). En la normal, × 0,95 y 0,85 con tres y cuatro, para que quien empieza no gane menos que antes de ella.
- **Se descartó** que los bots dejaran de dar de comer para guardar munición contra ella: en la alta ganaban menos.
- **Dónde come importa tanto como cuánto.** Comía encima de la planta y la tapaba. Come desde detrás, a 10 px, y así también se ve el aviso de las que van a despertar.
- **El chile decide partidas en equipo** ([lo que faltaba saber](a-biome-a-day.md#el-bot-plantaba-mal)): en la alta, `sinChile` 81 63 49 33 frente a 80 79 78 62 de `adaptativa`.

## Para los jefes que vengan

- **Cuál viene** lo dice una sola función, `bossesOf` (`systems/spawns.ts`). Hoy devuelve todos; para que dependa del bioma basta con que mire `w.biome`. Lo que se dice de cada uno está en su ficha (`words`).
- **Fases:** `brood` cuenta las veces que se ha escondido, que es la parte de su vida que le queda. `think` puede mirarlo sin campos nuevos, pero por la red no viaja: una fase que se vea ha de ser un estado propio.
- **Topes:** cada enemigo ocupa lo mismo en el snapshot, sea o no jefe, y caben hasta 32 estados por jefe (hoy ella tiene 10). Lo que alarga la pelea es otra cosa: a los 45 s deja de comer, y después del segundo 37 no llegan oleadas.

Relacionado: [la última noche](the-last-night.md), [biomas y última noche](biomes-and-last-night.md).
