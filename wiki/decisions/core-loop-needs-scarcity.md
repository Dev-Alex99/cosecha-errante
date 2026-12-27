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

## El día en grupo: nidos (issue #20)

- 2026-12-26: medido otra vez antes de tocar nada, leer la situación pasaba parado el 33, 61, 69 y 83% del día con 1 a 4 jugadores. «Parado» es medio segundo o más sin andar ni pulsar nada; con la definición de la auditoría (la lista de tareas del bot está vacía) salía 37, 66, 73 y 86%.
- 2026-12-26: se compararon tres ideas con prototipos de usar y tirar. Adelantar la noche cuando todos están parados hundía al equipo (del 78 al 3% con 2 en la alta) o, con una noche más corta en proporción, lo ganaba todo, y casi no quitaba ocio. Sujetar entre varios una planta inquieta para que siga creciendo quitaba de 5 a 9 puntos de ocio y solo compensaba con 2 jugadores. Se construyeron los nidos: parte de la noche espera de día y se abre gastando chile o calabaza.
- 2026-12-26: esconderse ganaba porque la noche dejaba de contar del todo a quien no estaba. Ahora cuenta en parte quien trabajó ese día.
- 2026-12-26 (revisión del PR #56): la primera versión contaba los nidos en el instante del amanecer y no devolvía los que faltaban. Esconderse dos segundos todos menos uno ganaba el 98, 99 y 100% en la alta con 2 a 4, frente al 87, 79 y 90%. Supera a esa versión: la noche depende de cuánto está cada uno, no de un instante, y quien llega de día trae su nido. Con eso el mismo truco gana el 88, 80 y 82%.
- 2026-12-26: aquel fallo también falseaba el peso de quien falta. Con las cuentas bien hechas, el 35% dejaba ganar el 97% a un equipo de 2 en el que uno se esconde; con el 70%, perder la conexión de verdad bajaba al 73, 65 y 70%. Se eligió el 55%.
- 2026-12-26: dos trucos más que salieron al buscar otros momentos. Esconderse mientras salen los enemigos los hacía más débiles, porque su vida se calculaba al nacer con quien estuviera. Esconderse solo los 10 primeros segundos de la noche ganaba el 97% con 2, porque quitaba enemigos cuando casi no hay; por eso el principio de la noche pesa menos.
- Aprendizaje: una cuenta que mira quién está en un tick concreto se puede engañar en ese tick. La prueba que lo evita suma todo lo que viene en un día y una noche y lo compara para muchos momentos de irse y volver.
- 2026-12-26: solo maíz dejó de ganar con 2 porque el maíz rebota en los nidos. Cambiar su comida, su cosecha, su daño o lo que dura en el suelo arreglaba un número de jugadores y rompía otro.
- 2026-12-26: lo que quedó peor en la alta. Con 3, abrir los nidos en cuanto se puede gana más que esperar a tener de sobra (92 frente a 80%): cuándo abrirlos no es una decisión, qué plantar y gastar para abrirlos sí. En solitario, abrirlos no cambia quién gana, y esperar siempre a la planta inquieta gana más que adaptarse (98 frente a 92%).
- Aprendizaje: con las cuentas con decimales, un contador que se compara con `=== 0` no llega nunca. Los nidos se quedaban atascados y el juego salía mucho más fácil; lo delató que el código de verdad no repetía las cifras del prototipo.

Relacionado: [alcance](scope-and-workflow.md), [bases técnicas](technical-foundations.md), [lo que nunca se probó](../environment/never-tested.md).
