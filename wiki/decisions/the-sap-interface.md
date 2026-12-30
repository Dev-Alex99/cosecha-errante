# La interfaz de savia (30 dic 2026)

El propietario eligió el estilo «La savia» en una prueba (#149) y pidió que la interfaz fuera espectacular. La prueba pintaba un lienzo 2D de toda la pantalla en cada cuadro: valía para enseñarla y no para el juego.

## Qué se decidió

- **DOM con lienzos pequeños, y nada en Pixi.** No suma llamadas de dibujo, y los biomas ya gastan muchas. Cada lienzo se pinta una vez y solo vuelve a pintarse al cambiar lo que dice.
- **Cada píxel guarda cuándo nace.** Así crecer y marchitarse es copiar, y no volver a dibujar la curva en cada cuadro.
- **Las cartas son una franja al pie, entre el tallo y los cultivos.** En la prueba tapaban media partida, y con ellas abiertas se sigue jugando. La cámara sigue a quien juega, así que por debajo solo queda el borde del caparazón.
- **La vida son diez hojas,** y no las nueve de la prueba: una por cada décima parte, y se cuentan. La última se marchita poco a poco: solo con hojas enteras, el primer golpe no se veía.

## Qué se descartó

- **Las raíces largas de la prueba.** Tapaban un nido en el arranque de una partida a 1280x720; miden 24 px menos.
- **Mover con `clip-path` lo que se acaba de perder.** Chrome guardaba los fotogramas: 2,6 kB por partida, con un tope de 2. Un destello que se apaga con `opacity` cuesta 1,0.
- **Un lienzo por cada sitio del almacén.** Al gastar un cultivo se creaban varios, y la basura subía de 4,3 a 9,5 MB/s. Ahora es uno solo.
- **Compartir letras con «¡Justo a tiempo!».** Aquel texto está en el mundo, mide 9 píxeles y se empaqueta como un clip; estas se tallan con trazos a cualquier tamaño.
