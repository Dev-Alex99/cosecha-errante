# Savia y mejoras (issue #94)

Cómo son hoy está en [el diseño](../../docs/DISENO.md#savia-elegir-una-mejora-de-tres). Aquí, qué se midió.

- 2026-12-29: el issue proponía que Grano duro quitara 14. Con 14, los bots sin coordinar (`medio`, normal, 2 jugadores) ganaban el 71%, fuera de su banda (40-60); sin la mejora, el 52. Con 12 se quedan en 57, y 48 57 52 56 con 1 a 4 (300 partidas).
- 2026-12-29: que el maíz abra nidos devuelve fuerza a plantar solo maíz, justo lo que los nidos habían frenado. En la alta con 2 ganaba el 100% frente al 92 de `adaptativa`. Bajar el daño a 13 o a 12 no lo quitaba por sí solo.
- La otra mitad era del bot: `adaptativa` tomaba la mejora, pero seguía plantando como si el maíz rebotara. Ahora, con ella, lo cuenta como llave de los nidos, y la elige antes que ninguna si tiene maíz para abrirlos.
- Con 12 y ese bot, en la alta (200 partidas por casilla, semillas 0 y 1, de 1 a 4 jugadores):

| | Semilla 0 | Semilla 1 |
|---|---|---|
| `adaptativa` | 94 94 94 93 | 92 90 95 95 |
| `sinMejoras` | 96 92 89 88 | 91 88 92 90 |
| `despierta` | 40 61 35 30 | 41 59 37 27 |
| `maiz` | 95 98 96 97 | 90 98 97 96 |

- **Lo que queda abierto:** con 2 jugadores, `maiz` sale 4 y 8 puntos por encima en las dos semillas. Cada tabla lo da por azar, pero las dos van hacia el mismo lado. No se arregla con el número: mientras el maíz abra nidos, pasa.
- Dejar que todo despierte junta 54 savias, seis veces lo que hace falta para las tres mejoras, y aun así pierde: la savia no paga lo que cuestan las plantas sueltas.
- No elegir nunca pierde poco: de 3 a 5 puntos con 3 y 4 jugadores, y nada en solitario. Las mejoras ayudan, pero no deciden la partida.

Relacionado: [núcleo sin decisiones reales](core-loop-needs-scarcity.md), [la bestia nota lo que come](what-the-beast-eats.md).
