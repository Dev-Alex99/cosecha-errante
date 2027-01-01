# Una bestia contenta ayuda, pero poco (issue #110)

Las reglas están en [el diseño](../../docs/DISENO.md#una-bestia-contenta-ayuda). Aquí, por qué la ayuda es del 4%. Todo son bots.

El punto de partida del issue era un 10%. El propietario pidió una ayuda sutil, y el único objetivo de equilibrio es que `medio`, solo en la normal, gane del 60 al 75%. Se buscó la mayor que no lo subiera más de 4 puntos ni hiciera ganar a una regla fija en la alta.

Victorias (%) en solitario en la normal, 2000 partidas por casilla, semillas 0 y 1:

| Crece más deprisa | `medio` | `aLoMismo` |
|---|---|---|
| nada | 73 73 | 50 52 |
| **4%** | 68 67 | 83 85 |
| 6% | 78 77 | 84 86 |
| 8% | 79 79 | 86 85 |
| 10% | 77 79 | 83 81 |

- 2026-12-30: del 6% en adelante `medio` sube de 4 a 6 puntos y sale del objetivo. Por eso 4%, sin tocar la noche.
- 2026-12-30: **que `medio` baje con el 4% no es que la ayuda perjudique.** Con 1000 partidas y el número movido poco a poco, da 68 70 74 69 72 74 72 71 entre 0,97 y 1,02, 69 70 77 con 1,03, 1,04 y 1,05, y 78 74 80 76 76 de 1,06 a 1,10. Un cambio minúsculo mueve al bot varios puntos arriba o abajo, y todas las semillas se mueven a la vez, porque los tiempos del bot y de las plantas son siempre los mismos. Más partidas no lo arreglan: hay que mirar también los números de al lado.
- 2026-12-30: **el 51% de `aLoMismo` en solitario era eso mismo.** Sin ayuda gana el 51%, pero con las plantas un 0,5% más rápidas gana el 81%, y con un 4% más lentas, el 86%. Solo entre 0,98 y 1 baja del 60%. Su banda en solitario pasó a 76-90%. No es que quien empieza lo tenga ahora más fácil: era una cifra que no representaba a nadie. No se ha buscado qué tiempos coinciden.
- 2026-12-31: **esos saltos eran de los bots, no del juego.** [Están corregidos](who-tells-the-normal.md), así que las cifras de `medio` y `aLoMismo` de esta página son de los de antes.

En la alta, con 1, 2, 3 y 4 jugadores, 200 partidas por casilla:

| | Sin ayuda, semilla 0 | 4%, semilla 0 | 4%, semilla 1 |
|---|---|---|---|
| `adaptativa` | 94 91 98 99 | 93 87 100 98 | 95 91 99 97 |
| `inquieta` | 98 91 98 87 | 98 94 97 90 | 97 93 97 88 |
| `sinChile` | 96 76 76 52 | 98 72 72 66 | 98 71 76 66 |
| `daChile` | 59 12 89 71 | 81 15 71 72 | 79 23 66 72 |
| `medio` | 2 0 4 51 | 2 0 7 62 | 1 0 8 61 |

- 2026-12-30: ninguna regla fija gana más que `adaptativa` sin que lo explique el azar. La que más se acerca es `inquieta`, con 97,5 y 93,5 frente a 94 y 89 con 1 y 2 (400 partidas, z de 2,5 y 2,3; la tabla avisa desde 3,3). En solitario ya ganaba el 98% sin la ayuda.
- 2026-12-30: `medio` con 4 en la alta pasa del 51 al 63% (1000 partidas), y su banda se movió con él.

Relacionado: [la bestia nota lo que come](what-the-beast-eats.md), [más huertos cuanta más gente](beds-by-team.md).
