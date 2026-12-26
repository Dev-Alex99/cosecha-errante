# Núcleo del juego sin decisiones reales

- 2026-12-26 (`d32b699`): la [auditoría del núcleo](../../docs/auditorias/2026-12-26-nucleo-del-juego.md) simuló 18 estrategias. Casi todas las que alimentaban a la bestia y disparaban cultivos ganaron el 100%; con 3-4 jugadores se ganó el 97-100% ignorando la granja. Las dos decisiones centrales del diseño no cambiaban el resultado.
- 2026-12-26: Claude decidió adoptar la propuesta de escasez para las primeras pruebas con personas, con noches al 75%, y no añadir cultivos hasta que los tres existentes tuvieran un uso claro (issue #19). Alejandro había autorizado avanzar sin consultar; la confirmación depende de las pruebas con personas (issue #21).
- 2026-12-26: quedaron sin resolver el día vacío con 4 jugadores (issue #20) y que disparar siempre siga siendo casi lo mejor.
- Aprendizaje: el bot inicial ganaba el 88% en solitario y eso pareció «exigente». Medía su torpeza. El equilibrio se juzga comparando estrategias, no con un solo bot.
- 2026-12-26 (`5b248b8`, PR #29): quince estrategias escritas de nuevo confirmaron la auditoría: cosechar madura, inquieta o despierta ganaba el 100% con 1 a 4 jugadores, igual que adaptarse. Ignorar la granja ganaba el 78, 95 y 100% con 2, 3 y 4.
- 2026-12-26: los bots no notaron que esquivar tardase el doble en recargarse. Los números de esquivar quedaron para las pruebas con personas.
- 2026-12-26 (issue #19): con los seis números de la auditoría y bots que conocen las reglas nuevas, un equipo sin coordinar de 3 o 4 ganaba el 85-93%, y plantar solo calabaza o solo chile igualaba o superaba a leer la situación. Separó mejor las reglas que los cultivos tarden más y que cada uno sirva para algo distinto que endurecer las noches.
- 2026-12-26: cuando los bots sin coordinar ganan la mitad, los coordinados ganan casi siempre. Las dos metas no se miden en la misma dificultad: por eso hay una alta.

## Lo que cambió al construirla (`fc8ee8d`, PR #49)

- 2026-12-26: los números de la auditoría no se adoptaron tal cual. La tabla de cuáles cambiaron y por qué está en el PR #49; las reglas, en [el diseño](../../docs/DISENO.md).
- 2026-12-26: callejón sin salida. Se buscó que `medio` ganara la mitad y que, en la misma dificultad, leer la situación ganara a toda regla fija. Con noches que separan a los bots coordinados, `medio` ganaba del 0 al 4%. Más hambre, otros tiempos de crecer y otra comida por cultivo arreglaban una casilla y rompían otra. Se paró ahí en vez de ajustar los bots hasta que la tabla quedara bien.
- 2026-12-26: la meta «leer la situación gana» se cumplió en parte: en la alta, 26 de 32 casillas y 6 empates. Con noches al 75% casi todo gana el 100%, así que la alarma de reglas fijas solo dice algo con `--dificultad alta`, que `verify` no ejecuta.
- 2026-12-26: supera a «disparar siempre siga siendo casi lo mejor». En la alta, disparar siempre ganó el 51, 14, 19 y 35% con 1 a 4 jugadores, frente al 94, 76, 86 y 86% de leer la situación.
- 2026-12-26: el chile y la calabaza despiertos nunca herían al corazón, un fallo anterior que encontró una prueba del issue #15. Se dejó igual durante la reorganización, para que las partidas siguieran idénticas, y se corrigió con las reglas (`fe379e5`).

## Esconderse gana

- 2026-12-26 (comentario del issue #20): al revisar el PR #49 con otras semillas, un equipo de 2 en la alta en el que uno oculta la pestaña cada noche y vuelve al amanecer ganó el 98% (120 partidas), frente al 78% de jugar los dos (150). Con 4 no pasó. Causa probable: la noche se multiplica por más de tres con el segundo jugador, y quien está ausente no cuenta.
- 2026-12-26: en esa revisión, plantar solo maíz con 2 jugadores también ganó más que leer la situación (87 frente a 78%). El PR lo daba por empate con su margen estricto; sumadas las dos medidas, el azar ya no lo explica.
- Las dos cosas quedaron encargadas al issue #20, con un límite: perder la conexión de verdad debe seguir sin hundir al equipo.

Relacionado: [alcance](scope-and-workflow.md), [bases técnicas](technical-foundations.md), [lo que nunca se probó](../environment/never-tested.md).
