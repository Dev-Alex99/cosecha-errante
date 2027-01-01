# Lo que se espera por una orden de partidas

- 2026-12-31: medidas las 14 órdenes de `partidas.yml` que terminaron ese día. De lanzarla a tener la tabla pasaban 49 min de media (69 la peor), 36 de ellos en cola. Del tiempo con una orden en marcha, el 62% era jugar; el 24%, esperar a la máquina más lenta; el 11%, fijar la versión, esperar máquina y hacer el informe; el 3%, instalar.
- El atasco eran tres órdenes largas, con 7-12 juegos de números: el 67% de lo jugado. Ocuparon el flujo 43, 42 y 30 min, y dos órdenes de menos de 2 min esperaron 46 y 48.
- Las ocho máquinas recibían el mismo trabajo, con menos de un 1% de diferencia, y unas tardaban más del doble que otras. Un reparto mejor no lo arregla; trozos más pequeños, sí.
- Por eso las órdenes se turnan por trozos de unos diez minutos (issue #291). Simulado con las llegadas de ese día: de 49 a 32-37 min de media, y las cortas, de 47 a 23-27. La más larga sale perdiendo, de 52 a 73-84.
- **Siete máquinas y no ocho.** Cada fusión necesita seis, y ese día la CI esperó máquina 1,2 min de media y hasta diez. Con ocho la simulación daba 29-33 min; con seis, 45-58.
- **Dos colas de cuatro máquinas,** una para las cortas y otra para las largas: las cortas bajaban a unos 27 min y las largas subían a 80.
- Las partidas de quien no usa lo que cambia una variante salen idénticas, bit a bit. De 484 casillas de dos órdenes de la cebolla, en 92 eran iguales las 200 partidas, y en 392, ninguna; no hubo intermedias. Eran un 17-18% de lo que costaron, y desde el issue #292 se copian.
- **Parar una casilla al llegar a ±7** ahorraba un 35%, pero se perdían 56 de 185 ▲ y 18 de 62 `*`: esas marcas piden más que un margen del 95%.
- **Con 100 partidas en lugar de 200** se veían 52 de las 62 `*`; con 50, 43. Ninguna de más en los dos casos: sirve para descartar números, no para elegir uno.
- Comparar cada partida con la de la misma semilla no estrecha el margen: ganar con unos números y con otros no tiene relación (correlación de 0,00 en 129 casillas).
