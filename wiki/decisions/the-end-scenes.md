# Las escenas del final (31 dic 2026)

Antes del árbol que cuenta el viaje (#148), ganar se ve en 7 segundos y perder en 5. Las dos usan la bestia de lado de [la escena de entrada](the-entrance-scene.md).

## Qué se decidió

- **Ganar es la entrada al revés:** la bestia se para, se echa y la hierba la cubre. Encima queda lo que el equipo levantó en el pueblo del camino, al nivel que tenga; sin nada levantado, la colina con su corazón, sus bancales y sus faroles.
- **Perder se ve siempre,** también a la décima vez, y se salta con una tecla. Empieza donde se estaba jugando: la cámara va al corazón, la oscuridad se cierra sobre él y se apaga. Sin eso, el paso a la escena era un corte seco. Queda un brote encendido.
- **Al ganar, la luz crece del corazón** (1 ene 2027, #333) y la escena sale de ella. La pantalla lisa dura un cuarto de segundo: al principio eran más, y no contaba nada. Con menos movimiento, un fundido, también al perder.
- **Al llegar al paso no hay escena.** Ahí se sigue jugando, y en una sala taparía la pantalla con la partida en marcha.
- **Lo primero que se pulsa no cuenta:** ni nada en los primeros 0,7 s, ni una tecla o un botón que ya venían pulsados. Quien pierde está disparando y andando.
- **En una sala, cada cual salta la suya** y espera en el árbol. Quien llega tarde, recarga o recupera la conexión cuando ya ha acabado va directo a él, y si alguien empieza otra partida, la escena se quita.
- **Nada espera a sus dibujos.** Se piden al acercarse el primer paso, cuando ya no compiten con la primera noche. Quien pierde antes, o no los recibe, ve el árbol como siempre.
- **Con menos movimiento** son dos imágenes quietas y la frase.
- **El último amanecer pasa de 7 a 4,5 s,** porque ahora la escena sigue contando lo mismo.

## Qué se corrigió al mirarla

- **El suelo del volcán y el del hielo repetían su dibujo** cada 256 unidades, y en una pantalla alta, también boca abajo. Ahora el mismo dibujo da la vuelta en unas columnas elegidas (`winds`) y se funde en un color antes de reflejarse.
- **La trama de puntos del cielo** salía a franjas donde una unidad ocupa menos de un píxel, como en un móvil. Ahí se cambia por pasos de color, también en la escena de entrada.

## Qué cuesta

- **La bestia de lado es una parte suya** (`hill`), que comparten las tres escenas: descargarla dos veces eran 6 kB.
- **Los dibujos ocupan unos 8 MB en la tarjeta gráfica** desde que se piden hasta que acaba el viaje. Al cerrarse la escena se sueltan.
