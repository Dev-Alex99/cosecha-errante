# Auditoría del bucle central

**Veredicto: la idea es buena, pero los números actuales la anulan. No conviene construir contenido encima todavía.** Hoy casi cualquier estrategia que alimente a la bestia y dispare algún cultivo gana el 100 %. Las dos decisiones del diseño existen en el código, pero no influyen en el resultado. Seis cambios de números y reglas las vuelven relevantes en simulación. Falta comprobar con personas si además son divertidas.

Convenciones: **[M]** medido en simulación, **[J]** juicio mío, **[F]** fuente externa.

## 1. Lo esencial

| # | Hallazgo | Tipo |
|---|---|---|
| 1 | Se produce muchísimo más de lo que se necesita. Un equipo que trabaja las 24 parcelas termina con 3.100-4.800 puntos de comida sin usar. Una travesía consume unos 225. | [M] |
| 2 | En solitario basta **una parcela** y la honda: 100 % de victorias sin disparar un solo cultivo. | [M] |
| 3 | Con 3-4 jugadores se puede **ignorar la granja**: lo que sueltan los parásitos da un 97-100 % de victorias. | [M] |
| 4 | Cosechar ya, esperar a inquieta o dejar despertar: las tres ganan el 100 % y resisten casi lo mismo. La apuesta no cuesta nada. | [M] |
| 5 | Coordinarse no aporta nada: equipos coordinados y descoordinados ganan el 100 %. | [M] |
| 6 | El día es tiempo muerto en grupo: con 4 jugadores, 63-68 % de ocio incluso trabajando las 24 parcelas. | [M] |
| 7 | El 88 % del bot actual en solitario mide la torpeza del bot, no la dificultad del juego. | [M] |

## 2. Cómo se midió

- Bots nuevos con estrategia intercambiable y límites humanos: retraso al percibir enemigos, error de puntería, pausa tras cada acción y probabilidad de esquivar. Hay tres niveles: novato, medio y experto. Salvo que se diga otra cosa, «medio».
- 100-200 semillas por celda en las matrices y 30-80 en los barridos. **Margen de error (95 %) cerca del 80 %: ±8 puntos con 100 semillas y ±12 con 40.** No hay que leer nada en diferencias menores.
- **Umbral:** por cuánto se puede multiplicar la vida de los parásitos antes de que la estrategia baje al 50 %. Sirve para comparar cuando todas ganan el 100 %.
- La propuesta se ajustó con unas semillas y se evaluó con otras distintas.
- El repo se reformateó durante la auditoría. Comprobé en 40 partidas que el código actual, mi copia y la copia con las reglas nuevas desactivadas dan el mismo resultado.

**Límites.** Los bots conocen las reglas, no se asustan, no se aburren y se reparten el trabajo sin hablar. Sirven para descartar («esto no puede ser una decisión»), no para aprobar («esto es divertido»). Los porcentajes de la propuesta dependen de estos bots.

## 3. ¿Son reales las dos decisiones? (juego actual)

Victoria % y, entre paréntesis, umbral. [M]

| Estrategia | 1 jug. | 2 | 3 | 4 |
|---|---|---|---|---|
| Equilibrada: cosecha ya, dispara si rinde | 100 (6,3) | 100 (6,5) | 100 (5,3) | 100 (5,3) |
| Espera siempre a inquieta (×2) | 100 (7,3) | 100 (6,9) | 100 (5,3) | 100 (5,3) |
| Deja despertar siempre (×3) | 100 (6,3) | 100 (6,3) | 100 (5,3) | 100 (4,7) |
| Dispara sin medida y alimenta | 100 (5,7) | 100 (6,5) | 100 (5,5) | 100 (4,7) |
| Solo cultivos, sin honda | 100 (4,2) | 100 (4,5) | 100 (3,6) | 100 (2,6) |
| Alimenta lo mínimo | 100 (5,7) | 100 (5,3) | 100 (4,0) | 100 (4,0) |
| Nunca dispara cultivos, 24 parcelas | 10 (0,4) | 75 (1,2) | 44 (0,9) | 49 (0,9) |
| Nunca dispara cultivos, 2 parcelas | 100 (1,3) | 73 (1,2) | 79 (1,0) | 72 (1,1) |
| Solo 2 parcelas de calabaza | 100 (2,2) | 100 (1,6) | 100 (1,6) | 100 (1,6) |
| Ignora la granja | 0 | 73 (1,2) | 97 (1,2) | 100 (1,3) |
| Solo maíz | 23 (0,4) | 100 (3,0) | 99 (2,0) | 100 (2,6) |
| Solo chile | 100 (2,8) | 100 (5,7) | 100 (5,5) | 100 (4,7) |
| Solo calabaza | 100 (7,9) | 100 (7,3) | 100 (4,5) | 100 (3,6) |
| Todo a munición, nunca alimenta | 0 | 0 | 0 | 0 |
| Solo honda: ni granja ni comida | 0 | 0 | 0 | 0 |
| 1 ausente en el equipo | – | 97 (3,2) | 100 (3,8) | 100 (3,4) |
| 1 juega, el resto ausente | – | 97 (3,2) | 88 (1,8) | 35 (0,9) |

**Decisión (a), munición o comida: no es real.** Hay que hacer un poco de ambas cosas, pero sobra para todo. Reservar entre 0 y 70 puntos de comida antes de disparar da exactamente el mismo resultado, un 100 %.

**Decisión (b), la apuesta de la planta: no es real.** Las tres opciones empatan. Despertar da más y la planta despierta solo persigue al jugador, que la mata con munición gratis.

**¿Hay estrategia dominante?** Más que una dominante, hay un listón tan bajo que casi todo lo pasa. Alimentar por encima de 70 sí domina: unas 24 raciones en vez de 16 terminan el viaje en 322 s en vez de 433 y **ahorran la cuarta noche entera**.

**¿Sobra la munición por culpa de la honda?** En solitario con granja pequeña, sí. En grupo, no del todo: sin disparar cultivos se gana el 44-79 %.

**Caso llamativo:** en solitario y sin disparar cultivos, plantar más empeora el resultado, de 100 % con 1-3 parcelas a 7 % con 24. Las plantas que no se atienden despiertan. Es la única señal de que la apuesta puede funcionar, y conviene conservarla.

### Economía por cultivo [M]

El ciclo incluye 2,5 s supuestos de atención. El daño por unidad sale de las simulaciones; el del chile suma unos 12 puntos estimados de quemadura.

| Cultivo | Cosecha | Ciclo | Comida/s por parcela | Daño/s por parcela | Daño por unidad | Parcelas para alimentar a la bestia |
|---|---|---|---|---|---|---|
| Maíz | madura | 15,5 s | 0,97 | 12,2 | 63 | 0,72 |
| | inquieta | 29,5 s | 1,02 | 12,8 | 63 | 0,69 |
| | despierta | 35,5 s | 1,27 | 15,9 | 63 | 0,55 |
| Chile | madura | 19,5 s | 0,72 | 6,0 | 58 | 0,97 |
| | inquieta | 31,5 s | 0,89 | 7,4 | 58 | 0,79 |
| | despierta | 37,5 s | 1,12 | 9,3 | 58 | 0,62 |
| Calabaza | madura | 26,5 s | 0,64 | 5,0 | 132 | 1,09 |
| | inquieta | 37,5 s | 0,91 | 7,0 | 132 | 0,77 |
| | despierta | 43,5 s | 1,17 | 9,1 | 132 | 0,60 |

- **Comida:** la bestia pide 0,7/s, igual para 1 que para 4 jugadores. Cualquier cultivo la cubre con una parcela, y hay 24.
- **Esperar siempre rinde igual o más** por parcela, y además cuesta menos acciones.
- **En papel el maíz gana en todo**; en la práctica gana la calabaza, porque lo escaso son las manos y no las parcelas. Ninguno es inútil, pero tampoco hace falta elegir.

| Honda: cuántas veces cubre la vida que aparece por noche | Noche 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| 1 jugador | 4,4× | 3,1× | 2,3× | 1,8× |
| 2 jugadores | 3,4× | 2,3× | 1,7× | 1,4× |
| 4 jugadores | 2,5× | 1,7× | 1,3× | 1,0× |

Es el máximo teórico, sin fallar ni moverse.

## 4. Presión y ritmo (juego actual)

Por minuto, estrategia equilibrada con 24 parcelas. [M]

| Minuto | Enemigos vivos 1 / 2 / 3 / 4 jug. | Comida almacenada 1 / 2 / 3 / 4 | Ocio % 1 / 2 / 3 / 4 |
|---|---|---|---|
| 1 | 0 / 0 / 0 / 0 | 163 / 299 / 335 / 394 | 0 / 26 / 35 / 63 |
| 2 | 1,4 / 1,7 / 2,0 / 2,0 | 802 / 1.198 / 1.208 / 1.299 | 0 / 12 / 16 / 27 |
| 3 | 0,9 / 1,3 / 1,6 / 1,5 | 1.407 / 2.177 / 2.195 / 2.357 | 0 / 18 / 27 / 53 |
| 4 | 1,1 / 1,5 / 1,7 / 1,8 | 2.005 / 3.088 / 2.999 / 3.087 | 0 / 15 / 25 / 46 |
| 5 | 2,4 / 4,0 / 4,2 / 3,3 | 2.637 / 4.050 / 3.901 / 4.061 | 0 / 11 / 18 / 35 |
| 6 | 0,5 / 0,8 / 0,7 / 2,9 | 3.006 / 4.633 / 4.368 / 4.354 | 0 / 19 / 34 / 31 |

- **El ocio de un solo jugador engaña:** está ocupado produciendo comida que no necesita. Con 2 parcelas por jugador, que ya bastan, el ocio diurno es del **73-88 %** con cualquier número de jugadores.
- **Nunca hay más de 6 enemigos de media**, ni en la noche 3 con 4 jugadores. La comida no baja de 80.
- **La amenaza sube, pero el almacén sube mucho más deprisa.** La partida es más cómoda al final que al principio.
- **1 contra 4:** el presupuesto nocturno se multiplica por 4,9 y la vida por 1,45, pero el hambre no cambia. El umbral es parecido (6,3 y 5,3): la dificultad está bien repartida y es demasiado baja para todos.

### El bot actual: ¿juego débil o bot que favorece?

**El juego es blando y, además, el bot es torpe.** Con 200 semillas gana 88 / 97 / 100 / 100 %. Un bot con errores humanos, pero que acude a defender y reparte tareas, gana el 100 %. [M]

- Pierde solo por mordiscos al corazón. **Nunca pasa hambre.** El hambre no le quitó vida en ninguna de las 800 partidas.
- Termina con 340-670 cultivos sin usar.

**Por qué casi nunca cae** (0,1-0,2 veces por partida): [M + lectura del código]

1. Casi nadie lo ataca. Las garrapatas van al corazón y las langostas a los cultivos. Solo las avispas (25 % de los enemigos desde la noche 2) y las plantas despiertas buscan al jugador.
2. Recibe 1,3-1,7 golpes por minuto, unos 16 puntos de vida. De día recupera 3 por segundo.
3. Huye y usa el impulso en cuanto algo se acerca a 34 px.

**Consecuencia [J]:** levantar a un compañero, la principal mecánica cooperativa, casi nunca ocurre.

## 5. Cooperación

**Hoy son cuatro personas jugando en paralelo.** [M]

| Victoria % | Jug. | Coordinados | Turnos de comida, sin repartir parcelas | Sin coordinar nada |
|---|---|---|---|---|
| Actual | 2 / 3 / 4 | 100 / 100 / 100 | 100 / 100 / 100 | 100 / 100 / 100 |
| Propuesta | 2 / 3 / 4 | 75 / 85 / 85 | 42 / 48 / 43 | 2 / 0 / 0 |

La última columna exagera: esos bots corren todos a la vez a alimentar, algo que las personas corrigen hablando. La del medio es más creíble.

**La escasez compartida crea dependencia sin asignar roles.** Un granero pequeño y común obliga a preguntar «¿la disparo o se la doy?». Un único granjero con el resto defendiendo pasa del 100 % a 0-8 %: todos tienen que cambiar de tarea. [M]

**Mecánicas candidatas**

| Mecánica | Resultado |
|---|---|
| Granero común pequeño y más hambre | **Recomendada.** Es la que crea la dependencia. |
| Riego por relevo: crece un 30 % más rápido si riega otro | **Descartada por ahora.** No mejora de forma clara con 2 ni 4 jugadores y con 3 empeora (78 → 40 %). [M] |
| Lo que no cabe cae al suelo 25 s | Incluida. Cualquiera puede recogerlo. [J] |
| Combinar cultivos (la llama detona la bomba) | Sin simular. Buena candidata para la fase 2. [J] |

## 6. Referencias externas

| Juego | Hecho | Qué trasladar [J] |
|---|---|---|
| Overcooked | «Too many tasks with the amount of players you have» es la base del diseño, y alteran la cocina para romper rutinas ([MCV](https://mcvuk.com/development-news/the-develop-post-mortem-overcooked/)). | El ocio diurno es el síntoma contrario. Medir tareas pendientes por jugador. |
| Overcooked | Puntuaciones distintas para 1, 2, 3 y 4 jugadores en más de 30 niveles ([Game Developer](https://www.gamedeveloper.com/design/road-to-the-igf-ghost-town-games-i-overcooked-i-)). | Tabla por número de jugadores, no fórmula lineal. |
| Deep Rock Galactic | Peligro 3: cantidad de enemigos 0,5 / 0,5 / 0,8 / 1,1 para 1-4 jugadores. La resistencia de los enemigos normales no cambia ([wiki](https://deeprockgalactic.wiki.gg/wiki/Hazard_Level)). | Escalar cantidad, no vida de enemigos comunes. |
| Don't Starve Together | Un grupo junto recibe menos sabuesos en total que si estuviera disperso ([wiki](https://dontstarve.wiki.gg/wiki/Hound_Wave/DST)). | Premiar estar juntos es una palanca posible. |
| Lovers in a Dangerous Spacetime | Cuatro puestos para dos jugadores ([Game Developer](https://www.gamedeveloper.com/design/game-design-deep-dive-power-ups-in-i-lovers-in-a-dangerous-spacetime-i-)). Forzar quién usaba cada mejora resultó confuso; dejaron elegir el rol ([Game Developer](https://www.gamedeveloper.com/design/co-op-communication-in-i-lovers-in-a-dangerous-spacetime-i-)). | Más puestos que manos, sin roles impuestos. |
| Dome Keeper | La mina da lo necesario para el combate, y el combate limita el tiempo de mina ([Game Developer](https://www.gamedeveloper.com/road-to-igf-2023/how-dome-keeper-focuses-on-systems-that-feed-into-one-another)). | Aquí falta la segunda mitad: la noche no limita lo que se puede cultivar. |
| Cult of the Lamb | «Only works when both sides of the game feed into the other» ([Unity](https://unity.com/en/blog/games/recipe-behind-smash-hit-cult-of-the-lamb)). | Igual que arriba. |
| Plants vs Zombies | Enseñar haciendo, repartir las mecánicas en el tiempo y no más de ocho palabras en pantalla ([Game Developer](https://gamedeveloper.com/design/gdc-2012-10-tutorial-tips-from-i-plants-vs-zombies-i-creator-george-fan)). | Día 1: solo maíz y alimentar. La inquietud, el día 2. |
| Vampire Survivors | Partidas con límite de 15, 20 o 30 minutos ([Wikipedia](https://en.wikipedia.org/wiki/Vampire_Survivors)). | Ver el aviso siguiente. |
| PlateUp! | El día empieza en 100 s y crece 25 s cada 3 días ([wiki](https://wiki.plateupgame.com/gameplay/DailyOperations); leído solo en el extracto del buscador). | La duración del día puede crecer con las tareas disponibles. |

**Aviso sobre la duración [J]:** el diseño apunta a 25-35 minutos. Al ritmo actual serían 14-20 ciclos de día y noche casi iguales. Probaría antes 12-15 minutos.

## 7. Propuesta: seis cambios

| # | Cambio | Hoy | Propuesta | Para qué |
|---|---|---|---|---|
| 1 | Daño de la honda | 10 | **5** | Los cultivos pasan a hacer falta para pelear |
| 2 | Granero común con límite; lo que no cabe cae al suelo | sin límite | **10 unidades en total** | Acaba con la acumulación |
| 3 | Hambre por segundo, 1 / 2 / 3 / 4 jugadores | 0,7 fijo | **2 / 2,7 / 3,2 / 3,6** | La comida compite con la munición |
| 4 | Parcelas | 24 | **12** (una fila de 3 por bancal) | Plantar pasa a ser una elección |
| 5 | Planta despierta sin nadie a menos de 120 px: va al corazón | siempre al jugador | **regla nueva** | La apuesta tiene un coste |
| 6 | Chile: daño / alcance | 26 / 96 | **20 / 80** | Con más escasez se volvía el mejor en todo |

Además, el presupuesto nocturno pasa de 1 / 2,3 / 3,6 / 4,9 a **1 / 3,4 / 4 / 5**. Es la **dificultad alta**. Para empezar recomiendo **multiplicarlo por 0,75**.

### Antes y después (victoria %) [M]

«Adaptativa» espera cuando es seguro y cosecha ya si falta comida, se acumula trabajo o anochece. En el juego actual también gana el 100 %. La columna «Antes» usa las 24 parcelas.

| Estrategia | Antes 1 / 2 / 3 / 4 | Propuesta 1 / 2 / 3 / 4 | Con noches ×0,75, 1 / 2 / 4 |
|---|---|---|---|
| **Adaptativa, medio** | 100 en todos | **85 / 81 / 85 / 87** | 94 / 94 / 100 |
| Adaptativa, novato | – | 36 / 44 / 33 / 14 | 74 / 88 / 84 |
| Adaptativa, experto | – | 93 / 88 / 84 / 94 | 100 / 100 / 100 |
| Cosecha siempre madura | 100 en todos | 82 / 68 / 63 / 70 | 100 / 96 / 100 |
| Espera siempre a inquieta | 100 en todos | 72 / 82 / 68 / 65 | 96 / 98 / 98 |
| Deja despertar siempre | 100 en todos | 22 / 66 / 43 / 16 | 52 / 96 / 84 |
| Nunca dispara cultivos | 10 / 75 / 44 / 49 | 0 en todos | 6 / 0 / 0 |
| Dispara sin medida y alimenta | 100 en todos | 88 / 91 / 78 / 64 | 98 / 100 / 98 |
| Alimenta lo mínimo | 100 en todos | 25 / 1 / 0 / 0 | 78 / 16 / 4 |
| Sin honda | 100 en todos | 0 / 1 / 0 / 0 | 14 / 8 / 0 |
| Ignora la granja | 0 / 73 / 97 / 100 | 0 en todos | 0 en todos |
| Solo maíz | 23 / 100 / 99 / 100 | 18 / 61 / 52 / 58 | 42 / 98 / 96 |
| Solo chile | 100 en todos | 73 / 73 / 83 / 92 | 98 / 98 / 100 |
| Solo calabaza | 100 en todos | 44 / 61 / 57 / 35 | 84 / 96 / 90 |
| Comida sobrante, equilibrada / adaptativa | 3.131 / 4.835 / 4.535 / 4.538 | 25 / 54 / 56 / 49 | – |

**Qué consigue**

- **(a) pasa a ser real en los extremos:** olvidar la comida o la munición hace perder.
- **(b) pasa a ser real:** dejar despertar por sistema es mala idea. Con 3-4 jugadores, leer la situación gana 17 puntos a la mejor regla fija de cosecha (8 en el barrido de 40 semillas, dentro del margen de error).
- **Vuelven a existir las derrotas**, y la habilidad se nota.

**Qué no consigue**

- **Con 1-2 jugadores, la estrategia adaptativa empata con la mejor regla fija.** Ahí la apuesta sigue floja.
- **Disparar siempre que haya un blanco sigue siendo lo mejor o casi.** Reservar 0 puntos gana el 88-96 % y reservar 35, el 66-78 %. La duda fina de «¿la guardo?» aún no existe.
- **Con noches ×0,75, el momento de la cosecha vuelve a importar poco.** Hay tensión entre accesibilidad y profundidad.
- **El chile solo empata con la mezcla** con 3-4 jugadores, y supera a la mezcla en uno de los barridos.
- **El día sigue vacío:** 77-83 % de ocio con 4 jugadores en los tres primeros días. Acortarlo a 45 o 30 s no baja esa proporción, solo los segundos perdidos.
- **El bot actual del repo gana 0 / 0 / 0 / 6 %** con dificultad alta. Hay que adaptarlo, y también revisar la prueba de `world.test.ts` que juega con él. También avisa de que un equipo desorganizado lo pasará mal.

### Qué aporta cada cambio (al quitarlo, 4 jugadores) [M]

| Se quita | Adaptativa | Madura | Inquieta | Despertar | Dispara sin medida |
|---|---|---|---|---|---|
| nada (propuesta) | 83 | 75 | 63 | 18 | 65 |
| honda a 5 | 100 | 100 | 100 | 100 | 100 |
| límite del granero | 100 | 100 | 100 | 100 | 90 |
| hambre nueva | 100 | 93 | 95 | 78 | 93 |
| 12 parcelas | 100 | 100 | 100 | 88 | 100 |
| planta despierta al corazón | 80 | 78 | 58 | 8 | 73 |
| noches nuevas | 78 | 85 | 68 | 20 | 88 |

- **Imprescindibles:** honda, granero, hambre y parcelas.
- **La regla 5 se nota en solitario y no con 4:** sin ella, un jugador que deja despertar siempre pasa del 23 al 76 %. Si hay que recortar, es la primera candidata.
- **Probadas y descartadas:** contagio entre plantas vecinas y corazón invulnerable entre mordiscos. No cambian nada con claridad.

### Dos arreglos que deben acompañarla

1. **Escalar por jugadores activos, no por los que están en la sala.** Con la propuesta, un ausente hunde al equipo: 0 / 37 / 7 % con 2 / 3 / 4 en sala. Escalando por activos sube a 90 / 72 / 73 %. [M]
2. **Dar contenido al día en grupo.** Lo más barato es una campana para adelantar la noche si todos están listos. Está sin simular. [J]

## 8. Qué solo pueden responder las personas

Los bots no miden diversión, comprensión, conversación ni frustración.

**Montaje:** 3 grupos (uno de 2, uno de 4 y personas solas), dos partidas cada uno: juego actual y propuesta con noches ×0,75, alternando cuál va primero. Sin explicar nada. Grabar pantalla y voz.

| Observar sin intervenir | Señal buena | Señal mala |
|---|---|---|
| Frases sobre el almacén («no gastes esa», «dale de comer») | Varias por noche | Silencio |
| Primera vez que alguien espera a propósito a una planta inquieta | Antes del día 3 | Nunca, o por descuido |
| Reacción cuando despierta una planta | Risa o aviso al equipo | No saben qué ha pasado |
| Manos quietas de día | Menos de 10 s seguidos | Más de 20 s |
| Causa de la derrota según ellos | Coincide con la real | «No sé», «es injusto» |
| Honda a 5 de daño | La usan para rematar | «No hace nada» |
| Granero lleno | Gastan o lo dejan en la planta | Se enfadan por perder cosecha |
| Cambios de tarea por persona | Todos cambian | Uno cultiva toda la partida |

**Preguntas al terminar, en este orden**

1. ¿Qué ha pasado al final? ¿Por qué habéis ganado o perdido?
2. Cuéntame una decisión difícil que hayas tomado. *(Si nadie recuerda ninguna, el bucle falla.)*
3. ¿Cuándo cosechabas y por qué en ese momento?
4. ¿En qué momento te has aburrido? ¿Y agobiado?
5. ¿Qué hacían los demás mientras tú jugabas?
6. ¿Qué harías distinto en la siguiente?

No preguntar «¿os ha gustado?». Anotar si piden otra partida por su cuenta, que ya es la puerta de la fase 1.

## 9. Recomendación sobre el plan [J]

1. Aplicar los seis cambios, la escala por activos y las tablas por jugadores **antes** de las pruebas con personas. Probar hoy el juego actual mediría un juego sin decisiones.
2. Añadir a la puerta de la fase 1: «cada grupo recuerda al menos una decisión difícil».
3. Añadir a las pruebas automáticas dos alarmas: ninguna estrategia fija gana más que la adaptativa por encima del margen de error, y ignorar la granja pierde.
4. No añadir cultivos hasta que los tres actuales tengan un uso claro. Diez cultivos sobre una economía con excedente serían diez adornos.

## 10. Reproducir

Todo está en `bots-nucleo/`, sin dependencias. `CE_SRC` elige el código que se simula; sin él se usa el repo. Los guiones que cargan `rules.ts` necesitan `propuesta-src`.

```
node strategies.ts 4 100 24                                  # matriz del juego actual
CE_SRC=$PWD/propuesta-src node compare.ts propuesta 4 100    # matriz de la propuesta
CE_SRC=$PWD/propuesta-src node ablation.ts 4 40              # quitar un cambio cada vez
```

- `SEED0=100000` usa las semillas de evaluación.
- `bots.ts` contiene las estrategias y `rules.ts` los números de la propuesta.
- Otros guiones: `economy`, `pacing`, `plots`, `reserve`, `relay`, `extras` (coordinación y ausentes), `oldbot`, `oldbot-propuesta`, `novatos`, `tune`.
- `propuesta.diff` es el parche con las reglas nuevas; `propuesta-src/`, la copia ya parcheada, no se subió. El parche se hizo sobre el código anterior al reformateo, así que habrá que trasladarlo a mano.
