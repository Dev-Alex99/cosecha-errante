# El menú vivo (1 ene 2027)

El menú enseñaba el caparazón vacío, y la raíz tapaba el corazón del que decía salir (#333, parte de #148). Ahora detrás hay una granja que alguien cuida.

## Qué se decidió

- **La granja no es una partida.** Son doce parcelas con su edad y un granjero que va de una a otra (`render/yard.ts`), dibujados con las mismas piezas que los de verdad. Una partida de mentira necesitaba la simulación, que no se descarga hasta que alguien juega solo.
- **Llega en su parte del código, con el menú.** El menú se ve y se puede pulsar sin ella: hasta que llega, está el caparazón de siempre.
- **Muda.** Suena lo mismo que antes: la tierra y la bestia.
- **Más maduro que creciendo.** Con plantas de todas las edades por igual, a ese tamaño todo era verde y no se veía de qué va el juego.
- **Al zarpar, lo de la partida manda.** Una parcela suya que no está vacía se ve desde el primer cuadro, y la granja del menú solo se queda donde no hay nada, hasta que se recoge. Quien entra en una partida empezada no ve recoger nada: el cambio es en un solo cuadro.
- **La raíz sale fina de las raíces del corazón** y engorda al alejarse. Del mismo grosor desde el principio, parecía clavada en él.

## Qué se midió

Menú abierto, 1280x720 a 60 cuadros por segundo, en un portátil con gráfica integrada, seis veces cada versión y por turnos:

- **El hilo principal usa entre un 5 y un 9% de un núcleo,** antes y después. La diferencia entre las dos versiones es menor que entre dos medidas de la misma.
- **Cabía porque se quitaron dos gastos que ya estaban:** lo que flota en el aire se escondía y se volvía a enseñar, y cada vez Pixi rehacía la escena entera; y un reloj suyo, que nadie usa, corría en cada cuadro.
- **Lo que no salió:** dejar siempre a la vista el brillo que parpadea en lo maduro rompía el botín, que cuenta con que se esconda.
- **Entrar con 250 ms de retraso en cada sentido,** mirando todos los cuadros: ni zarpando cuatro ni entrando en una partida empezada se ve la granja del menú sobre la de la partida.

## Qué queda

- Si ese navegador guarda un pueblo o un viaje, el menú podría enseñarlo.
