# Savia y mejoras (issues #94 y #95)

Cómo son hoy está en [el diseño](../../docs/DISENO.md#savia-elegir-una-mejora-de-tres). Aquí, qué se midió.

- 2026-12-29: el issue proponía que Grano duro quitara 14 y abriera nidos. Con 14, los bots sin coordinar (`medio`, normal, 2 jugadores) ganaban el 71%, fuera de su banda (40-60); sin la mejora, el 52. Con 12, 48 57 52 56 con 1 a 4 jugadores.
- 2026-12-29, **corregido:** con 12 y nidos, plantar solo maíz ganaba más que `adaptativa` con 2 jugadores en la alta. Aquí se escribió que podía ser azar, porque con 200 partidas no se distinguía. No lo era: +10,0 puntos (de 5,8 a 14,9) con 600 partidas y semilla 7, y +6,8 (de 3,5 a 10,4) con 1000 y semilla 11. En `main` eran +0,8. **200 partidas por casilla no bastan para descartar una diferencia de 5 puntos.**
- 2026-12-29: el maíz no abre nunca un nido, tampoco mejorado. Los nidos son lo que frena plantar solo maíz. En su lugar, el grano atraviesa al primero y da al siguiente.

Qué parte de la ráfaga atraviesa y qué le queda al grano para el segundo (`medio`, normal, victorias; los bots de `maiz` y `adaptativa`, en la alta, 600 partidas, semilla 7):

| Granos que atraviesan | Daño y empuje al segundo | `medio` | `maiz` | `adaptativa` |
|---|---|---|---|---|
| ninguno | | 50 54 45 55 | | |
| los 6 | todo | 52 **72** 52 64 | 90 **97** 89 88 | 94 91 97 98 |
| los 6 | la mitad | 52 **65** 51 **61** | | |
| los 6 | un cuarto | 50 **63** 48 54 | | |
| 2 del centro | la mitad | 51 60 48 58 | 88 90 82 78 | 94 90 93 91 |
| **4 del centro** | **un cuarto** | **50 57 49 55** | **88 91 81 77** | **93 90 91 92** |

- Se queda la última: es la que más se parece a que atraviesen todos sin que `medio` salga de su banda. Las filas de `medio` con 6 son de 600 partidas; las otras dos, de 1000.
- **Con 2 jugadores, `maiz` y `adaptativa` empatan en la alta:** 91 y 90 (600 partidas, semilla 7), 92 y 90 (600, semilla 11) y 91,7 y 91,2 (2000, semilla 23). Sin que ningún grano atraviese, 87,4 y 89,6: la mejora los acerca, no da la vuelta. Con 1, 3 y 4, `maiz` queda de 5 a 16 puntos por debajo.
- Con 2 jugadores `medio` es muy sensible a esto: bastan los seis granos con un cuarto del daño para pasar de 54 a 63.
- Dejar que todo despierte junta 54 savias, seis veces lo que hace falta para las tres mejoras, y aun así pierde: la savia no paga lo que cuestan las plantas sueltas.
- No elegir nunca pierde poco: de 3 a 5 puntos con 3 y 4 jugadores, y nada en solitario. Las mejoras ayudan, pero no deciden la partida.

## Las tres de granja (issue #95)

- 2026-12-30, **tres umbrales y no cuatro.** Con seis mejoras, el issue hablaba de una cuarta elección. Se probó una a las 14 savias (antes de la bestia contenta): `medio` solo hace 1,2 elecciones por partida, `adaptativa` de 2,1 a 3 en la normal, y en la alta las victorias no cambiaban. Con tres, cada persona acaba con la mitad de las mejoras y dos personas pueden acabar distintas.
- 2026-12-30, **lo que se descartó** ya en el issue: mejorar lo que aplastan las plantas despiertas.
- **Ninguna regla fija gana a `adaptativa`** en la alta, 200 partidas por casilla, semilla 0, de 1 a 4 jugadores. Con 2, donde la tabla separa más, elegir solo granja empata con ella; elegir solo armas pierde 7 puntos:

| Victorias (%) | 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| `adaptativa` | 98 | 97 | 100 | 100 |
| `soloGranja` | 98 | 98 | 100 | 100 |
| `soloArmas` | 96 | 90 | 100 | 98 |
| `sinMejoras` | 96 | 83 | 98 | 95 |

- **Qué elige `adaptativa`** en esas partidas, en % de jugadores que acaban con cada una. Ninguna sale siempre ni nunca, pero con 3 y 4 casi todos acaban con las tres de granja: en equipo falta comida más veces que muerden el corazón.

| | 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| Grano duro | 24 | 15 | 5 | 7 |
| Brasa larga | 49 | 17 | 12 | 7 |
| Pulpa pesada | 57 | 33 | 18 | 11 |
| Buena mano | 45 | 72 | 82 | 88 |
| Paciencia | 39 | 78 | 90 | 95 |
| Ración generosa | 35 | 77 | 93 | 94 |

- **Quitar una se nota** en lo suyo con 2, 3 y 4 jugadores: sin Buena mano se pierde menos cosecha en el suelo y se cosecha más, sin Paciencia se cosechan menos plantas inquietas, y sin Ración generosa hay que cosechar más para dar lo mismo. En solitario casi nada pasa del margen: se toman 2,5 mejoras y tarde.
- **`medio` solo, en la normal, gana el 73%** (±3, 1000 partidas), dentro del objetivo de 60-75 pero cerca de arriba. Los que empiezan (`aLoMismo`) mejoran en equipo: 19 30 6 con 2, 3 y 4, donde eran 11 16 1.
- **La puerta juega 40 partidas en la alta y no 20.** Las 20 primeras de `medio` con 4 ganaban el 40%, cuando en 2000 gana el 67%: con esa muestra la puerta se cerraba sin que las reglas estuvieran mal.

Relacionado: [núcleo sin decisiones reales](core-loop-needs-scarcity.md), [la bestia nota lo que come](what-the-beast-eats.md).
