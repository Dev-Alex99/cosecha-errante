# Más huertos cuanta más gente (issue #127)

Cómo es hoy está en [el diseño](../../docs/DISENO.md#los-bancales-un-huerto-que-crece-con-el-equipo). Aquí, qué se midió y qué se descartó. Lo pidió el propietario tras jugar acompañado: los huertos no crecían con el equipo y la dificultad sí.

- 2026-12-29, **qué pasaba:** con 12 parcelas para todos, a cada persona le tocaban 12, 6, 4 y 3, y los enemigos por persona eran × 1, 2,1, 1,4 y 1,5 los de quien juega solo.
- 2026-12-29, **parcelas:** 12/15/18/21 y hambre 2/3,2/4/4,8. Con 12/18/21/24 y la noche de entonces, `medio` ganaba 48 99 100 100. Subir más el hambre (4,7/6,2/8,8) para que la comida no sobrara hundía la alta: `adaptativa`, 91 0 12 0, y ganaba plantar solo maíz.
- 2026-12-30, **la regla:** en la normal, a cada persona le tocan los mismos enemigos que jugando solo (noche × 0,49/1/1,5/2). La alta no se tocó.
- 2026-12-30, **lo que se descartó:** que un equipo que empieza (`aLoMismo`) ganara del 50 al 80%. Bajar la noche no lo consigue: con ella casi vacía gana 66 82 41 con 2, 3 y 4. Lo hunden sus propias plantas despiertas, unas 25 por partida. Sigue en el issue #130, sin decidir.
- **Lo que se acepta:** un equipo que ya juega bien ve la normal tranquila. Mata más deprisa, así que a la vez hay los mismos enemigos que jugando solo, repartidos entre más gente: en la noche 3, unos 2 de media y el 26-30% del tiempo ninguno (`medio`). Que la última noche dé miedo es de los issues #99 y #100.

Victorias definitivas, con las mejoras y de 1 a 4 jugadores:

| | Normal (1000 partidas) | Alta, semilla 0 (200) | Alta, semilla 1 (200) |
|---|---|---|---|
| `adaptativa` | 100 100 100 100 (100 partidas) | 94 91 98 99 | 93 89 100 97 |
| `maiz` | 100 100 100 100 (100 partidas) | 90 85 78 68 | 87 85 71 68 |
| `medio` | 72 100 100 100 | 2 0 4 51 | 1 0 2 48 |
| `aLoMismo` | 51 13 14 1 | 6 0 0 0 | 5 0 0 0 |

- En la alta, `adaptativa` roza el 100% con 3 y 4, pero la tabla aún separa las estrategias que juegan peor. Lo que ya no vería es una que jugara mejor.
- Con `medio` al 100% en equipo, la normal ya no nota si el juego se hace algo más fácil o difícil. Por eso la puerta juega también `medio` con 3 y 4 en la alta. Un límite de 0,15 desviaciones a cada lado, con 20 partidas, da 1 falso rojo de cada 50 y nota `perDay` 9 y 13 siempre, el maíz a 7, 48 veces, y a 15, 41.
- **Dónde van los bancales:** ganó el hueco de arriba, el de abajo y el del oeste, a la distancia de los demás. Más afuera quedaban lejos de la pantalla y entre los nidos; pegados al corazón, llenaban el sitio donde se pelea; alargando las filas, se plantaba encima del anillo de los nidos.
- **`aLoMismo`** sustituye a un primer bot que ponía a dos personas en el mismo píxel. Este juega como gente en su primera partida: ve dónde están los demás pero no adónde van, mira la granja cada segundo y medio y corre entero al corazón.

Relacionado: [núcleo sin decisiones reales](core-loop-needs-scarcity.md), [savia y mejoras](sap-and-upgrades.md).
