# Lo que se espera por una orden de partidas

- 2026-12-31: medidas las 14 órdenes de `partidas.yml` que terminaron ese día. De lanzarla a tener la tabla pasaban 49 min de media (69 la peor), 36 de ellos en cola. Del tiempo con una orden en marcha, el 62% era jugar; el 24%, esperar a la máquina más lenta; el 11%, fijar la versión, esperar máquina y hacer el informe; el 3%, instalar.
- El atasco eran tres órdenes largas, con 7-12 juegos de números: el 67% de lo jugado. Ocuparon el flujo 43, 42 y 30 min, y dos órdenes de menos de 2 min esperaron 46 y 48.
- Las ocho máquinas recibían el mismo trabajo, con menos de un 1% de diferencia, y unas tardaban más del doble que otras. Un reparto mejor no lo arregla; trozos más pequeños, sí.
- Por eso las órdenes se turnan por trozos de unos diez minutos (issue #291). Simulado con las llegadas de ese día: de 49 a 32-37 min de media, y las cortas, de 47 a 23-27. La más larga sale perdiendo, de 52 a 73-84.
- **Siete máquinas y no ocho.** Cada fusión necesita seis, y ese día la CI esperó máquina 1,2 min de media y hasta diez. Con ocho la simulación daba 29-33 min; con seis, 45-58.
- **Dos colas de cuatro máquinas,** una para las cortas y otra para las largas: las cortas bajaban a unos 27 min y las largas subían a 80.
- Las partidas de quien no usa lo que cambia una variante salen idénticas, bit a bit. En dos órdenes de la cebolla eran iguales las 200 partidas de 92 casillas, y ninguna de las otras 392. Costaban un 17-18% de cada orden, y desde el issue #292 se copian.
- Ese «todas o ninguna» no es una regla. Con `PLAYER.reviveRange=25`, entre 46 y 125 partidas de cada 200 salían iguales en equipo, y en solitario, todas. Por eso se miran 40 repartidas entre las semillas, y no una. En esas casillas cambiaban entre 13 y 31 de las 40.
- **Parar una casilla al llegar a ±7** ahorraba un 35%, pero se perdían 56 de 185 ▲ y 18 de 62 `*`: esas marcas piden más que un margen del 95%.
- **Con 100 partidas en lugar de 200** se veían 52 de las 62 `*`; con 50, 43. Ninguna de más en los dos casos: sirve para descartar números, no para elegir uno.
- Comparar cada partida con la de la misma semilla no estrecha el margen: ganar con unos números y con otros no tiene relación (correlación de 0,00 en 129 casillas).
- 2027-01-01 (issue #309): **`comparar` y `romper` comparten cola,** porque a la vez, y con `partidas`, dejaban 3 máquinas libres de 20. Probado con seis órdenes alternas: un grupo de `concurrency` vale para todo el repositorio y, con `queue: max` en los dos flujos, esperan en orden y no se cancelan.
- Cuesta espera. Simulado con las 35 órdenes que llegaron entre las 00:30 y las 05:00 de ese día, de lanzarla a tener el informe: `comparar`, de 13 a 63 min de media; `romper`, de 17 a 67. Por eso `romper` pasó de cuatro máquinas a seis: la estimación era de 23 min los dos.
- **La medida dio menos que la estimación.** La misma rama (`feat/148-endings`, 1070 roturas), sin cola y con el mismo resultado: 15,0 min con cuatro máquinas y 14,0 con seis. La parte más lenta bajó de 14,4 a 11,3 min, pero con seis una empezó 67 s tarde y el informe esperó máquina 77 s. Con lo medido, la espera media simulada queda entre 30 y 50 min.
- Lo que no se reparte: cada máquina pasa antes todas las pruebas sin romper nada, entre 67 y 120 s, y unas tardan casi el doble que otras.
