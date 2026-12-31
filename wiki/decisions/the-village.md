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
- **Entregar cuesta vida, no el viaje.** En la alta, en solitario (170 partidas), quien lo entrega todo empieza la etapa siguiente con unos 194 de vida; quien entrega lo que le sobra, con 208, y quien no entrega nada, con 223. Las victorias no se separan más de lo que explica el azar.
- **En solitario se reconstruye despacio:** en un viaje, `medio` termina entre 0 y 1 niveles, y en equipo, dos, que son los que permiten las reliquias.

## Guardarlo (issue #165)

- **El viaje solo puede esperar en el pueblo.** Allí no hay enemigos, disparos ni avisos en marcha, así que cabe en unos 3 kB y no depende de los estados de cada enemigo, que cambian con cada versión. Guardarlo en cualquier momento pedía conservar para siempre el formato entero de la simulación.
- **El día no se alarga por irse y volver.** Se guarda la hora que era sin contar el salto de quienes estaban listos. Tampoco se puede repetir la suerte: el azar sigue desde el día en que se paró.
- **Un archivo por pueblo, y no una base de datos.** Los escribe un solo proceso, son pequeños y ninguno depende de otro. Se copia la carpeta y ya está la copia de seguridad.
- **El código es la llave, y por eso tiene 8 letras.** Con 4, como las salas, y 20 000 pueblos, uno de cada 50 intentos habría abierto uno. Con 8 hay 10^12, y los códigos equivocados tienen el mismo freno que los de las salas.
- **Lo que no se entiende no se toca.** Un archivo dañado o de una versión más nueva no se abre, pero tampoco se escribe encima: quizá alguien pueda recuperarlo.
- **Al leer se ajusta en lugar de rechazar.** `isVillage` sigue siendo estricta con lo que viaja por la red; `mendVillage` y `readSaved` acercan a los límites de ahora lo que escribió otra versión con otros números. Un nivel terminado no se pierde nunca.
- **El navegador no olvida un código por sí solo.** La primera versión lo borraba cuando el servidor no encontraba el pueblo, y un volumen sin montar habría hecho perder para siempre los de todos los que entrasen ese día.
- **Quien vuelve por el menú recupera su sitio con la clave que tuvo.** Si solo dijera el número, cualquiera con el código podría quedarse con las mejoras de otro mientras vuelve; y sin él, su sitio seguía reservado 45 s y entraba en uno vacío.
- **Con el juego en dos pestañas, en solitario guarda la primera que llega.** La otra lo dice y no escribe encima.
- **Si dos personas abren el mismo pueblo a la vez, van a la misma sala.** Con dos copias, la última en guardar borraría lo de la otra.
