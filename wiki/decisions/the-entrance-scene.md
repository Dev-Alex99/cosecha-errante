# La escena de entrada (31 dic 2026)

El propietario pidió transiciones, animaciones y una historia, algo espectacular (#155). La escena cuenta en 34 segundos que la colina donde se vive es la bestia, y acaba en el menú sin corte: es la misma.

## Qué se decidió

- **La dibuja el juego.** De la granja, la comida y la noche se encarga una partida de verdad, con su mundo tocado antes de cada tick; la bestia de lado tiene sus propios dibujos. Un vídeo pesaría más y no acabaría en la misma bestia.
- **Primero come y luego cae la noche.** Al revés, el amanecer venía dos veces.
- **El despertar no se acorta.** Párpado, tres golpes, más de un segundo quieta y la llamada. Cuando sobraban seis segundos, salieron del principio, donde casi no pasaba nada.
- **El amanecer entra desde un lado,** y lo que toca la luz ya no está. La primera versión llenaba la pantalla de amarillo de golpe, y a oscuras molestaba.
- **La ve una vez todo el mundo,** también quien ya tiene un pueblo. No quien llega con un enlace, vuelve a una partida o lleva más de dos segundos leyendo el menú: con una red lenta, el menú se veía once segundos, desaparecía y volvía.
- **Saltarla no pulsa lo que aparece debajo.** El mismo toque empezaba una partida sin querer: 4 de 4 donde está «Jugar solo».
- **«Con sonido» no la salta.** Hasta el primer gesto el navegador calla, y quien mira no sabe por qué.

## Qué se midió

Build de producción, 1280x720, a 2,5 MB/s y con 40 ms de latencia:

- **Se ve a los 1,03 s de abrir la página.** De ellos, unos 0,35 s son pintar el bosque, que el menú también espera. La primera cuenta decía 0,5 s, y era mentira: el reloj de la escena corría con la pantalla tapada, y la primera cosecha no la veía nadie. Ahora no empieza hasta que se ve.
- **Lo que tarda en llegar el bosque** depende del orden: se pedía el último, después de la sala y del sonido.
- **Destellos:** uno por segundo como mucho, contados como pide WCAG 2.3.1 (tres es el límite). En el amanecer ningún color pasa del 25% de la pantalla.
