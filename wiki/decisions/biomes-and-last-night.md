# Biomas y última noche (issues #128 y #99)

Cómo es hoy está en [el diseño](../../docs/DISENO.md). Aquí, qué decidió el propietario tras jugar acompañado y qué se vio al probarlo.

- 2026-12-29, **ganar:** para ganar hay que superar la última noche, con su jefe. Lo decidió el propietario; hasta entonces bastaba con llegar al final del viaje.
- 2026-12-30, **biomas:** el propietario pidió que la bestia camine por sitios distintos (estaciones, volcanes, hielo, bosque) que cambien cómo se juega y cómo se ve, con mucha atención a lo visual y a las animaciones: «el juego debe ser muy bonito y variado». Se adelantan de la capa 6 a la 5.
- 2026-12-30, **lo que sustituyen:** los caminos corto, rico y peligroso (#102 y #103). Queda la votación, ahora entre dos biomas; el #103 se cerró.
- 2026-12-30, **una regla por bioma:** la propuesta es que cada uno cambie solo una y que lo que se ve la explique. Volcán: crece deprisa y despierta enseguida. Hielo: crece despacio y aguanta. Los números se miden en el #133.

## Prueba visual (rama `proto/128-biomes`, 9055de7)

Bosque, volcán y hielo en el juego, sin tocar la simulación. Imágenes en la rama `capturas/128`. A 2026-12-30, el propietario no ha elegido estilo.

- **Funcionó:** que la frontera entre dos biomas avance con el terreno y se deshaga sobre el caparazón. La vista de la bestia entera es la más bonita, y jugando no se ve.
- **Quedó flojo:** el bosque, que apenas se distingue de la granja de siempre, y el suelo del volcán de día.
- **Costó:** de 9 a 12 kB por bioma, y de 320 a 620 ms para pintar cada suelo de una vez. Usó 11 de las 12 llamadas de dibujo permitidas, y el hielo se pasó del tope de basura (5,2 de 5 MB/s).
- **Se lee peor:** el jugador en la nieve de día, y en el hielo siete enemigos con daltonismo 1 s después de empezar a anochecer.

Relacionado: [más huertos cuanta más gente](beds-by-team.md), [prioridad de arte y audio](art-and-audio-priority.md).
