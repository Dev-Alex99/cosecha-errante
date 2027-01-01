# El pueblo entre etapas (issue #164)

Cómo es hoy está en [el diseño](../../docs/DISENO.md#el-pueblo-lo-que-queda-de-un-viaje-para-otro). Aquí, qué se midió y por qué es así. Todo es del 31 dic 2026.

- **La parada es un día más, no un menú.** La bestia come, las plantas crecen a su ritmo y el almacén es el de siempre: así entregar compite con llenarlo y con dar de comer. Con las plantas paradas no habría qué elegir, y con más tiempo se llenaría todo sin riesgo.
- **El reloj lo pone el juego.** Dura como mucho un día normal; con más de la mitad lista quedan 12 s y con todos, 3 (`STOP`). Nadie puede alargarlo, y quien se ausenta no hace esperar. Quien está listo puede arrepentirse: el reloj vuelve a donde iba, y no a los 12 o a los 3 s. Con un solo salto sin vuelta, en solitario la bestia se marchaba 3 s después de pulsar sin querer la R, que está al lado de la E. Los 12 s de la mayoría se cuentan aparte de los 3 de todos: si no, uno que dijera que sí y que no los empezaría de nuevo una y otra vez.
- **La reliquia es lo que frena.** Cada nivel pide una, y en un viaje solo se puede entregar en dos paradas: el granero no se acaba en el primero, por mucho que se junte. La del último jefe queda para el viaje siguiente.
- **El camino pasa por debajo de la cabeza de la bestia, y no por encima** (`WAY`). Por encima, la tapaba quien iba andando, y en el dibujo no había por dónde ir. Sus dos bocas son más anchas y, junto a ellas, quien anda contra el borde resbala hacia dentro: sin eso, quien solo mantenía A o D se quedaba parado a 15 unidades.
- **`isVillage` es estricta:** solo acepta lo que alguien puede dejar jugando. Un granero con todo lo que pide y sin terminar no se podría acabar nunca. Las reliquias que nadie entrega se guardan hasta 15, una por cada nivel que podrán tener las cinco obras.
- **El valle es siempre bosque,** venga de donde venga: así el pueblo se conoce, y un viaje no carga otro paisaje. `biome` es el del valle y `ahead`, el de la etapa siguiente.
- **La obra se levanta con los dos dibujos que ya hay, cortados en piezas de 14x11.** Dibujar los pasos intermedios pedía unos seis fotogramas por nivel, y cada uno pesa de 3 a 5 kB. Así no pesa nada: solo un mapa de qué piezas cambian, que una prueba compara con los dibujos.
- **Terminar un nivel suena con una sola receta de 3,2 s,** y las piezas caen al ritmo que marca. Con un sonido por pieza, las treinta últimas se pisaban.
- **Cuánto cambia el juego tenerlo terminado: casi nada, según los bots.** Solo `medio`, en la normal, con las noches de #196, 250 partidas: gana el 58% sin granero y el 54% con sus tres niveles, que es la misma cifra. Con equipos (25 partidas de cada), 92, 88 y 92% sin él y 88, 96 y 92 con él. El tope pedido era de 10 puntos más. Tres sitios se notan al guardar para disparar y para dar, no en ganar: la bestia empieza la tercera etapa con unos 15 de vida más.
- **Para quien empieza y va solo, en cambio, cambia mucho, y no por los tres sitios.** `aLoMismo` en solitario, en la normal, 200 partidas: gana el 58,5% con el pueblo vacío y el 77,5% con el granero acabado. Quitándole los tres sitios al pueblo terminado, sigue ganando 20 puntos más (±8) que con el vacío; los sitios dan 3,5 (±8). Lo que cuesta es el viaje a entregar: se va con plantas maduras en casa, despiertan sin nadie y muerden el corazón. La tabla de arriba solo miraba a `medio`, que no lo sufre.
- **La bestia vela lo maduro mientras no hay nadie en casa (issue #226).** Quien jugaba solo volvía del pueblo a un corazón mordido por lo que había despertado. `aLoMismo` en solitario, en la normal, con las mismas 2.000 semillas: gana 8,6 puntos más (±2,4) y levanta 0,17 niveles más por viaje (±0,03). Con las reglas de #227, 9,8 más (±2,6) y 0,08 niveles (±0,02), y **ir al pueblo deja de costar**: quien no va nunca gana el 64,3%; quien va, el 62,8% con la vela (−1,6 ±2,5) y el 53% sin ella. En equipo no cambia nada, porque siempre se queda alguien. En la alta, `adaptativa` en solitario tampoco cambia: +0,8 (±4,3) en 600 partidas.
  - **Quedarse allí hasta el final no compensa.** `seQueda` planta, se va y no vuelve hasta que la bestia se levanta: en la alta, en solitario, gana 9 puntos menos que `adaptativa` (±5,7), y con dos, 7,5 menos (±5,5).
  - **Lo que se probó antes.** Solo avisar no servía: 0,72 niveles por viaje pasaban a 0,63, porque volver a cosechar se comía el tiempo de entregar. Alargar la parada 15 s daba +0,06, y 30 s, menos victorias. Que el día esperase hasta 20 s a que alguien llegara al pueblo daba +0,06 sin la vela, y con ella, solo 0,05 más: no paga otra regla.
- **Entregar cuesta vida, no el viaje.** En la alta, en solitario (170 partidas), quien lo entrega todo empieza la etapa siguiente con unos 194 de vida; quien entrega lo que le sobra, con 208, y quien no entrega nada, con 223. Las victorias no se separan más de lo que explica el azar.
- **En solitario se reconstruye despacio:** en un viaje, `medio` termina entre 0 y 1 niveles, y en equipo, dos, que son los que permiten las reliquias.

## Lo que deja un jefe espera (issue #276)

- **El premio llegaba tarde a casi todos.** El jefe cae en la última noche, con el almacén lleno, y lo que hay en el suelo dura 25 s. En la normal, en solitario, `medio` recogía el 51% y `aLoMismo`, el 41%.
- **Ahora no caduca hasta que la bestia deja el pueblo.** Cabe en una frase y da a elegir: gastar, dar de comer o entregar. Se descartó que lo que no cabe se lo coma la bestia, porque decide el juego en lugar del equipo, y que dure un minuto, porque con el almacén lleno sigue sin poder recogerse.
- **Con los mismos viajes, con la regla y sin ella** (de 80 a 200 de cada; los bots van a buscarlo en los dos casos, si sigue allí):

| Bot | Jugadores | Recogido | Entregas más por viaje | Niveles de granero más |
|---|---|---|---|---|
| `medio`, normal | 1 | 51 → 91% | 0,31 ±0,26 | 0,02 ±0,03 |
| `medio`, normal | 3 | 84 → 99% | 0 ±0,47 | 0 |
| `medio`, normal | 4 | 74 → 94% | 0 | 0 |
| `aLoMismo`, normal | 1 | 41 → 89% | 0,53 ±0,53 | 0,04 ±0,04 |
| `adaptativa`, alta | 1 | 62 → 83% | 0,49 ±0,35 | 0,07 ±0,05 |
| `adaptativa`, alta | 2 | 82 → 93% | 0,17 ±0,69 | 0 ±0,03 |
| `adaptativa`, alta | 3 | 81 → 94% | 0,39 ±0,56 | 0,01 ±0,02 |
| `adaptativa`, alta | 4 | 82 → 91% | −0,13 ±0,50 | 0 ±0,03 |
| `todoAlPueblo`, alta | 1 | 62 → 91% | 0,46 ±0,67 | 0,08 ±0,07 |

- **El granero no sube antes:** lo frena la reliquia, y no la cosecha. En equipo ya se entregaba todo lo que se podía. Ni la vida al empezar la tercera etapa ni las victorias cambian más de lo que explica el azar.
- **Al marcharse no hay nada que ver:** la pantalla está a oscuras, porque todos duermen. Se dibujó una despedida y se quitó.

## Guardarlo (issue #165)

- **El viaje solo puede esperar en el pueblo.** Allí no hay enemigos, disparos ni avisos en marcha, así que cabe en unos 3 kB y no depende de los estados de cada enemigo, que cambian con cada versión. Guardarlo en cualquier momento pedía conservar para siempre el formato entero de la simulación.
- **El día no se alarga por irse y volver.** Se guarda la hora que era sin contar el salto de quienes estaban listos. Tampoco se puede repetir la suerte: el azar sigue desde el día en que se paró.
- **Un archivo por pueblo, y no una base de datos.** Los escribe un solo proceso, son pequeños y ninguno depende de otro. Se copia la carpeta y ya está la copia de seguridad.
- **El código es la llave, y por eso tiene 8 letras.** Con 4, como las salas, y 20 000 pueblos, uno de cada 50 intentos habría abierto uno. Con 8 hay 10^12, y los códigos equivocados tienen el mismo freno que los de las salas.
- **Lo que no se entiende no se toca.** Un archivo dañado o de una versión más nueva no se abre, pero tampoco se escribe encima: quizá alguien pueda recuperarlo.
- **Al leer se ajusta en lugar de rechazar.** `isVillage` sigue siendo estricta con lo que viaja por la red; `mendVillage` y `readSaved` acercan a los límites de ahora lo que escribió otra versión con otros números. Un nivel terminado no se pierde nunca.
- **El navegador no olvida un código por sí solo.** La primera versión lo borraba cuando el servidor no encontraba el pueblo, y un volumen sin montar habría hecho perder para siempre los de todos los que entrasen ese día.
- **Quien vuelve por el menú recupera su sitio con la clave que tuvo,** aunque parezca ocupado: la conexión nueva sustituye a la anterior. Si solo dijera el número, cualquiera con el código podría quedarse con las mejoras de otro mientras vuelve; y sin ella, su sitio seguía reservado 45 s y entraba en uno vacío. Quien llega sin clave va a un sitio que no sea de nadie, y solo si no queda ninguno, al de quien se fue antes.
- **Con el juego en dos pestañas, en solitario guarda la primera que llega.** La otra lo dice y no escribe encima.
- **Si dos personas abren el mismo pueblo a la vez, van a la misma sala.** Con dos copias, la última en guardar borraría lo de la otra.

## El mirador (issue #102)

- **Se vota en el pueblo, y no en cada amanecer.** Allí hay un día entero sin enemigos para pensarlo, y es algo que el pueblo da. Sin mirador, el orden lo sigue decidiendo la semilla.
- **Solo se elige la segunda tierra.** Quedan dos, así que la otra es la última: con un voto se decide todo lo que queda del viaje.
- **Hoy los dos órdenes no valen lo mismo.** En la alta, con las mismas 727 partidas jugadas hacia los dos lados desde el primer pueblo, ir antes al volcán gana el 81,3% e ir antes al hielo, el 74,8%: 6,5 puntos más (±4,3). En la normal, con `medio` y 1101 partidas, 84,7 y 80,5%: 4,3 más (±3,1). Pasa con 1, 2, 3 y 4 jugadores, y ni la vida, ni la comida, ni el almacén, ni las plantas con que se llega le dan la vuelta. Votar siempre volcán no gana más que `adaptativa` por encima de lo que explica el azar (200 partidas de cada). Hay que repetirlo cuando cambie el final; la elección está bien si ninguno gana por más de unos 5 puntos.
- **Para comparar dos órdenes, hay que emparejar las partidas.** Con partidas sueltas, 200 de cada dejan un margen de ±6 puntos y no se ve la diferencia.
- **Un bot atascado parece un juego difícil.** Al volver del mirador, los bots andaban derechos contra la fuente y se quedaban allí hasta que caía la bestia: `medio` ganaba con el pueblo vacío el 43, 71, 81 y 87% con 1 a 4 jugadores. Rodeándola, 50, 83, 84 y 85, y con todo construido, 55, 87, 88 y 88 (±5 a 7). Antes de creer una cifra así, hay que mirar dónde acaban las partidas.

## El taller (issue #246)

- **Una del taller como mucho en cada oferta, y siempre junto a las de siempre.** Así nadie se queda sin una mejora que solo da.
- **Una mejora se compara con otra en el mismo sitio, y no solo con no tenerla.** El bot que coge siempre la del taller deja pasar otra. En la alta, con cuatro, Fuego lento se midió contra una carta que no hace nada y contra los números de Brasa larga. La que no hace nada gana lo mismo que evitar el taller (+0,0 ±9,2, 200 partidas), y Brasa larga, también (−2,0 ±9,1): para estos bots, lo que se le haga al chile se nota poco.
- **Fuego lento hiere 10 y quema 8 s.** Con 5 y 6 s perdía 22 puntos contra Brasa larga (±12,6, 100 partidas, con cuatro), y enseñar al bot a prender pronto y a no repetir no lo arregló. Subir solo el golpe a 10, tampoco (−21 ±12,5). Con 10 y 8 s quedan iguales: +3,3 ±7,2 con cuatro (300 partidas) y +0,7 ±10,4 en solitario (150).
- **La Honda de roble también tiene que costar a quien solo tira piedras.** Con un cultivo cada 1,5 s como único precio, un equipo de cuatro ganaba 15,3 puntos más (±8,6): quien no gasta cultivos no pagaba nada. Con las piedras saliendo un 25% más despacio, −2,3 ±7,3 (300 partidas).
- **Un número elegido entre varios se confirma con otras semillas.** La honda de 7 con un cultivo por segundo daba +6,0 ±12,0 en las cien partidas en las que se eligió, y +11,5 ±8,7 al añadir cien nuevas: se descartó.
- **Tener el taller en pie no hace más fácil la normal.** En solitario, 400 partidas: `aLoMismo` gana lo mismo que con el pueblo vacío (+0,0 ±6,5) y `medio`, también (+2,3 ±5,3). Con los primeros números, `aLoMismo` ganaba 12,8 más; con mejoras del taller que no hacían nada, 3,3 ±6,4: casi todo venía de ellas, y no de tener más cartas.
- **Una carta que no hace nada ya cuesta.** Quien coge siempre la del taller deja pasar otra. Con el segundo nivel, en la alta y con cuatro, una sola carta vacía por persona quita 14,7 puntos (±6,8, 300 partidas), y si están vacías todas las del taller, 23 (±7,9, 200). Una mejora que sale peor que evitar el taller se compara primero con esa cifra.
- **El mejor de varios intentos se desinfla.** Con cuatro, la Calabaza de mecha con un segundo de mecha y un 50% más de golpe perdía 6,4 puntos (±11,1) en las 110 partidas con las que se eligió, y 16,7 (±7,2) en 300 nuevas.
- **La mecha dura 0,7 s, y no dos.** Con dos, contra quien se mueve, el bot falla demasiado: con cuatro, −34,5 ±12,2 (110 partidas).
- **Lo que hundía la calabaza de mecha era que el bot la guardaba.** Creía que valía más y esperaba a un grupo mayor: tenía cinco en el almacén en lugar de una y tiraba un 19% menos, así que hacía el mismo daño por partida que la de siempre. Subir el golpe no podía arreglarlo. Se vio contando bombas en 16 partidas, no mirando victorias.
- **Sazón no toca el maíz.** Con toda la comida a la mitad perdía 62 puntos. Con la mitad solo en chile y calabaza, y el doble de efecto, 22 (±9,6).
- **El primer bot no sabía usar lo nuevo.** Tiraba la calabaza adonde estaban los enemigos y no adonde estarían, y contaba dos veces a los que ya iban a caer. Antes de cambiar un número hay que enseñárselo (`test/crafty.ts`).
- **Cada quien lleva una sola del taller.** Con el segundo nivel, en la alta y con cuatro, quien cogía tres ganaba 93 de cada 100 partidas y quien no cogía ninguna, 73. Quitar una carta cualquiera lo bajaba 5 puntos como mucho: lo daba juntarlas, no una. Con un tope de dos, 88; con uno, 80, que ya no se distingue del azar con el margen de siempre, y 80 contra 74 en solitario (300 partidas). Debilitarlas todas las habría dejado por debajo de la vacía en solitario.
- **Quien sirve para comparar se distingue en una sola cosa.** Se pensó que con cuatro valía cualquier arma, y `soloArmas` no lo podía decir: no guardaba chile para el Rescoldo y también cogía armas del taller. Un bot igual que `sinTaller`, pero con armas de siempre, ganó 56 contra 72: la ventaja sí era del taller. Por eso a `soloTaller` lo juzga `sinTaller`, y no `adaptativa`.
- **La Calabaza de mecha perdía en solitario por el bot, y no por sus números.** Contra el Rescoldo se paraba a 90 y su llama llega a 80: esperaba con el chile en la mano, y más si tenía otra cosa que tirar. Acercándose, en 300 partidas del volcán pasa de 208 ganadas a 284, y la carta vacía, de 270 a 285. Se vio midiendo en qué se iba cada segundo de la costra. Con el bot arreglado, el golpe de 105, que se había subido para compensarlo, ganaba 87 en solitario contra 74 de `sinTaller`; con 88, 86 contra 74. Se quedó en 80, sin volver a medir. Los demás bots siguen parándose ahí (#307).
- 2027-01-01: **la ventaja de la Calabaza de mecha en solitario era, en buena parte, del bot: no hay que bajarle el radio.** En la alta, con 400 partidas, ganaba 88 contra 68 de la carta vacía. Con mecha, el bot duda más antes de tirar: tiraba 3,5 calabazas por minuto en lugar de 4,6, y la bestia comía 87 puntos por minuto en lugar de 71. Quien llevaba la vacía no dudaba. Con el mismo cuidado en los dos (`saves`), 83 contra 81. Con el radio a × 1,25 y los bots de antes seguía ganando 12 más, y quedaba casi igual que Pulpa pesada.
- **La Honda de roble dispara un cultivo cada 1,3 s, y no cada 1,5.** Con cuatro cantoras perdía 17 puntos contra la vacía (200 partidas). Con × 2,5, en 400 partidas de otro sorteo, no se aparta más de 5 en ninguna casilla: con 1 y con 4, sin huésped, +5 y −1; con cantora, 0 y −2; con arriero, +4 y +1. La Reina que vuelve tarda 94 s en caer, y no 81.
- **La carta vacía no respetaba al huésped:** quien la llevaba jugaba con los números de todos. Ningún bot juntaba las dos cosas hasta ahora, así que no estropeó ninguna medida anterior.
