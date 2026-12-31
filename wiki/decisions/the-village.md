# El pueblo entre etapas (issue #164)

Cómo es hoy está en [el diseño](../../docs/DISENO.md#el-pueblo-lo-que-queda-de-un-viaje-para-otro). Aquí, qué se midió y por qué es así. Todo es del 31 dic 2026.

- **La parada es un día más, no un menú.** La bestia come, las plantas crecen a su ritmo y el almacén es el de siempre: así entregar compite con llenarlo y con dar de comer. Con las plantas paradas no habría qué elegir, y con más tiempo se llenaría todo sin riesgo.
- **El reloj lo pone el juego.** Dura como mucho un día normal; con más de la mitad lista quedan 12 s y con todos, 3 (`STOP`). Nadie puede alargarlo, y quien se ausenta no hace esperar.
- **La reliquia es lo que frena.** Cada nivel pide una, y en un viaje solo se puede entregar en dos paradas: el granero no se acaba en el primero, por mucho que se junte. La del último jefe queda para el viaje siguiente.
- **El valle es siempre bosque,** venga de donde venga: así el pueblo se conoce, y un viaje no carga otro paisaje. `biome` es el del valle y `ahead`, el de la etapa siguiente.
- **Cuánto cambia el juego tenerlo terminado: casi nada, según los bots.** Solo `medio`, en la normal, con las noches de #196, 250 partidas: gana el 58% sin granero y el 54% con sus tres niveles, que es la misma cifra. Con equipos (25 partidas de cada), 92, 88 y 92% sin él y 88, 96 y 92 con él. El tope pedido era de 10 puntos más. Tres sitios se notan al guardar para disparar y para dar, no en ganar: la bestia empieza la tercera etapa con unos 15 de vida más.
- **Entregar cuesta vida, no el viaje.** En la alta, en solitario (170 partidas), quien lo entrega todo empieza la etapa siguiente con unos 194 de vida; quien entrega lo que le sobra, con 208, y quien no entrega nada, con 223. Las victorias no se separan más de lo que explica el azar.
- **En solitario se reconstruye despacio:** en un viaje, `medio` termina entre 0 y 1 niveles, y en equipo, dos, que son los que permiten las reliquias.
