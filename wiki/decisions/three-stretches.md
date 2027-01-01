# Tres etapas (issue #160)

Cómo es hoy está en [el diseño](../../docs/DISENO.md#la-travesía-tres-etapas). Aquí, qué se midió y qué se descartó. Todo es del 31 dic 2026 y con un solo jefe, la Reina, en el bosque: el volcán y el hielo acaban con una última noche de asaltos hasta que tengan el suyo.

- **En cada paso la bestia recobra dos tercios de lo que perdió.** Una cantidad fija (80) ayudaba igual a quien llegaba entero que a quien llegaba en las últimas. Solo `medio`, 400 partidas en la normal:

  | Recobra | Acaba el viaje | Vida al entrar en la segunda etapa |
  |---|---|---|
  | 80 siempre | 32% | 210 |
  | La mitad de lo perdido | 34% | 196 |
  | **Dos tercios** | **35%** | **211** |
  | Cuatro quintos | 36% | 222 |

  Las victorias casi no cambian. Se eligió por lo otro: nadie empieza una etapa ya perdida.
- **Todo se conserva entre etapas,** así que cada una empieza con un equipo más fuerte. Con las mismas noches, las dos últimas eran un paseo. Por eso `NIGHT.byStretch` las multiplica por etapa, dificultad y número de jugadores.
- **En solitario, la segunda etapa no se multiplica.** Con × 1,4 y × 1,8, `medio` caía a menudo en las noches de antes: solo el 67% de las segundas etapas llegaba a su última noche. Con × 1 y × 1,4 llegan 86-89% y 93-97% (normal, tres veces 300 partidas). Con × 1,1 en la segunda no bastaba: 81% con dos de tres semillas.
- **Las mejoras de granja, primero.** El bot elegía armas, y en nueve días la granja da más: cada una se cobra todos los días que quedan. Ahora toma antes dos de granja (`FARM_FIRST`).
- **Las bandas solo juzgan la primera etapa.** El resto se mide y se enseña sin fallar: cuando lleguen los otros dos jefes, esos números cambiarán. Objetivo en la normal con los tres: `medio` en solitario, entre el 25 y el 40% del viaje; en equipo, entre el 45 y el 65. Con asaltos en lugar de los dos que faltan, en solitario gana entre el 43 y el 47%, y en equipo, 77, 88 y 82% (60 de cada).
- **Quien empieza, en equipo, no acaba el viaje:** en la normal, `aLoMismo` gana el 61% solo y ninguna con dos, tres o cuatro (100 partidas de cada). Superan la segunda etapa entre el 25 y el 40% de las que la empiezan, y nunca la tercera. **La causa es que van todos a la vez a dar de comer,** no que las noches sean duras. Corrigiendo sus fallos de uno en uno (40 partidas, con dos y con cuatro):

  | Qué se corrige | 2 | 4 |
  |---|---|---|
  | Nada | 0% | 0% |
  | Solo uno da de comer | 55% | 38% |
  | Solo la mitad acude al corazón | 3% | 15% |
  | Se reparten los bancales | 0% | 3% |
  | Ven antes el aviso, o apuntan mejor, o miran más a menudo | 0% | 0% |

  La bestia recibe casi la misma comida por minuto. Lo que cambia es que se despiertan muchas menos plantas y el corazón pierde mucha menos vida. Es un bot: dice qué fallo pesa más, no que la gente lo cometa.
- **En el suelo caben 80 unidades** (`PICKUP.most`), y al pasarse desaparecen las más antiguas. En partidas tan largas, quien solo plantaba maíz dejaba tantas que un snapshot llegaba a 1.750 bytes, y no debe pasar de 1.400. Con el tope, el mayor es de 1.337 (`maiz`, cuatro, alta, 100 partidas). No resuelve el #174, que pide que nada se pierda.
- **Lo resuelve amontonarlo** (31 dic 2026, #174). Lo del mismo cultivo que cae a menos de 20 px se junta, y el tope pasa a ser de 60 montones: con el suelo lleno, lo que cae va al más cercano de los suyos y no desaparece nada. Con cuatro en la alta y pesando todos los snapshots más llenos, el mayor de `maiz` pasa de 1.421 bytes a 1.130 en la misma tanda de partidas, y es de 1.256 en 1.245 partidas.
  - **Con 40 px el juego era más difícil,** y se descartó. `aLoMismo` con cuatro superaba la primera etapa el 41,6% de las veces, y sin montones, el 47,1% (1.800 partidas, las mismas; error típico de la diferencia, 1,7 puntos). Con 20 px es el 45,5%, que el azar explica. Es por juntarse, no por el tope: sin juntar nada y sin tope salen las mismas cifras que antes. Tampoco es que los bots persigan lo que sobra de un montón, porque pasan menos tiempo yendo a por botín (10,9%, antes 13,3%). Por qué juntar de lejos cuesta etapas no se ha comprobado.
  - **Cada unidad guarda su tiempo,** en lugar de uno para el montón. Con uno solo había que elegir: renovarlo al caer algo encima premiaba tirar la cosecha al mismo sitio, y hacer la media quitaba tiempo a lo recién cortado, que la pantalla dice que dura 25 s.
  - **Por la red viajan** cuántas hay y cuántas están a punto de irse, en lugar de lo que le queda a la más vieja: así parpadean solo esas.
- **Un bioma ocupa unos 3 MB en la tarjeta gráfica,** no los 15 que se suponían. El que queda atrás se suelta a los 10 s de dejar de verse, y el siguiente se pide en el paso. `pnpm medir biomas` cuenta lo que queda imagen por imagen: midiendo el total, la textura de las luces, que cambia de tamaño con la cámara, tapaba lo demás.
- **El juego no espera a la bestia.** Se para a ver salir el sol, pero la partida sigue, así que lo que ha dejado de andar lo recupera después, un 35% más deprisa (`render/way.ts`). La cámara se aleja mientras tanto y el nombre del bioma sale cuando ya se ve entrar.
- 2026-12-31, **el ajuste final, con los tres jefes** (#141). Los objetivos están en `scripts/equilibrio/targets.ts`; lo que se aprendió:
  - **El final dependía del tercer bioma por lo que quedaba plantado.** Con el volcán delante, la lava dejaba 1 planta en solitario y 5 con dos personas al llegar la Reina; con el hielo, 7 y 11. Y mientras duraba ella, las plantas seguían el ritmo del bioma. Igualar solo el ritmo dejaba aún 56 frente a 80 (`medio`, dos personas, tercera etapa); que el Rescoldo soltara unidades al perder cada parte, como el Hambre Blanca, no lo arreglaba (57 y 76). **Que el bosque brote entero con el falso amanecer, sí:** 95 y 92, 93 y 92, 95 y 92 con 2, 3 y 4.
  - **Que brotara todo maduro a la vez era una trampa en solitario:** doce plantas despertando juntas vaciaban el corazón en 3,7 s. Brotar menos (6, 7 o 9 por persona) dejaba a `medio` peor y devolvía la diferencia entre biomas (39 y 63 con 7). Que maduren una detrás de otra, no: 76 y 81 (240 partidas).
  - **Un jefe que muerde cada vez más tiene que decirlo cuando empieza.** La última Reina decidía así las derrotas en equipo y el reloj seguía diciendo «amanece cuando caiga». Ahora su noche no acaba en el snapshot hasta que pierde la paciencia (`encode.ts`), y de ahí salen el rugido, el color y el texto.
  - **Quien empieza no llegaba al final por la horda.** En la normal, las noches de la segunda y la tercera etapa crecen la mitad que antes. Los jefes toman su vida de esas noches, así que llevan más `toughness`; el resultado no es el mismo que antes: en solitario, por ejemplo, la última Reina es más dura.
  - **`medio` y `aLoMismo` se mueven juntos.** Con la última Reina un 10% más dura, `medio` en equipo baja de 93 a 74-78, pero `aLoMismo` pasa de 7, 21 y 17 a 3, 13 y 7. Mordiscos más caros solo para los equipos hundían a `aLoMismo` y apenas movían a `medio`. Se eligió que quien empieza tenga opción.
  - **En la alta los números van aparte** (`toughness` y `LAST_NIGHT.beforeHer` tienen una fila por dificultad): un término medio no servía para las dos.
  - **Aguantar en el bosque se queda como estaba.** En la normal, `aguantaReina` pasa la primera etapa el 7, 18, 27 y 24% de las veces (objetivo, 20 como mucho), e `ignoraReina`, el 21, 23, 21 y 19 (objetivo, 10); en la alta, ninguna. Ni más mordisco (15 y 20) ni que se enfurezca antes (15 s) lo bajan: a la primera le ganan las plantas despiertas, que le quitan un 81% de la vida, y a la segunda, las piedras perdidas. Desde la noche de ese mismo día ya no: [si nadie la ataca, se rehace](the-nest-queen.md#si-nadie-la-ataca-se-rehace-issue-228).
  - **`medio` con dos y con cuatro se queda por encima de su objetivo,** a propósito: bajarlo le quitaba a quien empieza la poca opción que tiene. Así quedó, con 200 partidas por equipo (`pnpm objetivos`):

    | Acaba el viaje, % | 1 | 2 | 3 | 4 | Objetivo |
    |---|---|---|---|---|---|
    | Normal, `adaptativa` | 100 | 100 | 100 | 100 | 90-100 |
    | Normal, `medio` | 40 | **92** | 75 | **84** | 25-40 solo, 45-75 en equipo |
    | Normal, `aLoMismo` | – | 9 | 16 | 10 | 10 o más |
    | Alta, `adaptativa` | 76 | 64 | 64 | 79 | 45-75 |

    De volcán antes a hielo antes, `medio` cambia 1, 0, 4 y 17 ±10 puntos, y `adaptativa` en la alta, 13, 2, 10 y 9. El margen es de unos 6 puntos por equipo, y de 13 entre los dos órdenes.
  - **Esa última cifra engañaba** (#240). En solitario no era 1, sino 18: con cien partidas por orden el margen es de ±13, y un tercio de ellas cae antes del primer pueblo, cuando aún no hay orden. Ni las semillas ni el mirador tenían que ver. `pnpm objetivos` compara ahora solo las que salen del primer pueblo (`desdePueblo`), con cinco veces más partidas de quien lo nota.
  - **Las cifras de `medio` y `aLoMismo` eran de unos bots que fallaban,** y los objetivos de la normal ya son otros: [quién dice si la normal está bien](who-tells-the-normal.md).
- 2026-12-31, **que dé igual a qué tierra se vaya primero** (#240). Las mismas partidas jugadas hacia los dos lados:
  - **Se perdía al final, por falta de munición.** Quien acababa en el volcán llegaba a la última Reina con menos unidades, y pasaba sin ninguna más del doble de tiempo: el Hambre Blanca suelta unas cincuenta durante la pelea, y el Rescoldo, ninguna. Ahora lo que queda donde cae un jefe (`yields`) son cuatro de cada cultivo con el Rescoldo y una con el Hambre Blanca. Si solo las deja el Rescoldo, con cuatro personas gana por 11 puntos ir primero al hielo; con cinco y cinco, `medio` subía 8 puntos con cuatro.
  - **Y en el hielo, por los mordiscos** del Hambre Blanca, que en solitario se llevaban casi el triple de vida que los del Rescoldo. Muerde la mitad (1,1).
  - **El Rescoldo en solitario era mucho más blando que en equipo** (0,5 de vida; 1,25, 0,9 y 1,2 con dos, tres y cuatro), y por eso convenía ir antes a por él. Ahora tiene 1,1, y en solitario un jefe no es más duro en el tercer paso que en el segundo. Con eso `medio` se queda donde estaba.
  - **La primera elección había tenido suerte.** Con 0,9 y las semillas de la búsqueda, la diferencia era de 6,8 ±4; con 3000 semillas nuevas, de 11,8 ±2,9. La que se quedó dio 8,7 ±2,9 en esas y 3,9 ±3,0 en otras 2800 que no habían elegido nada.
  - **Con tres, la última Reina tiene algo más de vida** (2,7 → 2,77). Lo que ahora dejan los jefes subía a `medio` de 71 a 76; así queda en 72. Con cuatro sube de 81 a 86 y se queda: el mismo cambio en ella (2,83) lo bajaba a 80, pero dejaba 11 puntos entre los dos órdenes, y el mordisco de antes del Hambre Blanca (2) no lo bajaba (87) y dejaba los mismos 11.
  - **No sirvieron** (en solitario, donde la diferencia era de 18 ±5): que las plantas del hielo crecieran más deprisa (1,05 en lugar de 1,15: 19), que el falso amanecer devolviera más vida y comida (19), que el Rescoldo tuviera menos vida (22), que el último bosque madurara más despacio (21 a 24) ni más deprisa (24). Que el Hambre Blanca tuviera menos vida, robara menos del almacén o avisara antes tampoco se notó, pero eso solo se midió con 300 partidas (±9).

## La alta en solitario se queda por encima de su objetivo (#351, 1 ene 2027)

Con los bots que ya saben hasta dónde llega su llama (#307), `adaptativa` gana 80 ±2 en la alta y en solitario, y el objetivo es 45-75. Se buscaron números que solo leyera esa casilla y **no se cambió ninguno:** los que la bajaban castigaban a quien se queda solo.

`seQuedaSoloAntes` es un equipo de dos del que uno se va al empezar la tercera etapa. Todo es de la alta, con 200 partidas, menos las filas de la semilla 1, con 400. La prisa es `LAST_NIGHT.angrier[1][0]` (hoy 1), y la noche, `NIGHT.byStretch[1][2][0]` (hoy 1,55).

| Prisa | Noche | En solitario | Quien se queda solo |
|---|---|---|---|
| **1** | **1,55** | **80** | **65** |
| 2,5 | 1,55 | 77 | 64 |
| 1 | 2,1 | – | 50 |
| 2,5 | 2,1 | 71 (semilla 1) | 46 |
| 2,5 | 1,85 | 75 | 54 |
| 2 | 1,85 | 75 | 55 |
| 2,5 | 1,7 | 79 | 57 |
| 2 | 1,7 | 80 | 60 |
| 1 | 1,85 | 75 | 57 |
| 1 | 1,55, semilla 1 | 79 | 64 |
| 1 | 1,85, semilla 1 | 78 | 60 |

- **La tabla se lee por quienes están, no por quienes empezaron.** Al que se queda solo le toca la casilla de un jugador. Ahí la noche le cuesta mucho y la prisa casi nada.
- **La elegida había tenido suerte.** Noche 1,85 sola daba 75 y quitaba 8 a quien se queda solo, justo lo pedido. Con otra semilla y 400 partidas daba 78. La de prisa 2 y noche 1,85 también cumplía por lo justo en la primera tanda, y no se confirmó.
- **Más vida a los jefes no sirve:** con un 30% más al Rescoldo o al Hambre Blanca, o un 40% en vez de un 15% a los dos en la tercera etapa, ganaba 81, 79 y 78. Solo alarga la pelea.
- **Subir la segunda etapa tampoco:** de 1,25 a 1,75 bajaba a 57, pero la pelea con el Hambre Blanca pasaba de 92 a 141 s, porque de ese número sale la vida del jefe.
- **Mucha prisa castiga por sorpresa.** Con 4 (y noche 1,85) ganaba 71, pero a los 50 s de acabar la noche un mordisco del Rescoldo quitaría 46 de los 240 de vida; con 2,5, 19, y hoy, 5.
- **Una regla que distinga a quien viajó siempre solo** lo arreglaría, y se descartó: no compensa por unos puntos.

Relacionado: [la última noche](the-last-night.md), [cada día, un bioma](a-biome-a-day.md), [lo que se construye al amanecer](a-choice-at-dawn.md), [la Reina del nido](the-nest-queen.md).
