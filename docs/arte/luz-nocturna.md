# Luz nocturna en Pixi: resultado de la prueba

26 dic 2026. Prueba en la rama `spike/night-light` (`0afabe2`), sin PR y no pensada para fusionar. Las imágenes no se subieron.

**Ya está en el juego** (#38), con el diseño de abajo salvo en esto:

- **Donde se juntan dos luces cuenta la más fuerte;** no se suman. Con cuatro jugadores juntos, el suelo que parece de día baja del 53 % al 23 % de lo que les rodea.
- **El atardecer es malva** (`#84608c`) y las luces se encienden antes, a los 0,45 s. Desde 1 s la diferencia mediana ya no baja de la de noche; con protanopia aún cuesta ver hasta 5 de 37 enemigos en la primera mitad.
- **Los personajes no bajan de `#b8aede`.** Con `#9e92d0` se distinguían algo peor.
- **La luz del chile es roja** (`#ff4028`): con protanopia destaca más que sobre naranja.
- **Los avisos** llevan una línea clara de 3 px por fuera de la roja.
- **Sin faroles,** que son una decisión de arte.
- **Si la tarjeta no acepta el shader,** un color sobre todo el suelo y luces suaves encima.

Los números actuales los da `pnpm luz`. Lo que sigue es el informe de la prueba, sin cambios.

## Decisión

**Sí: la luz que supone la dirección de arte funciona en el juego real.** Suelo multiplicado por un mapa de luz en 6 bandas con tramado; personajes teñidos aparte con un mínimo de brillo; avisos, disparos y botín por encima. Se puede dibujar el arte definitivo contando con ella, siguiendo las [reglas](#reglas-para-el-arte).

- **Aspecto:** con piezas de la dirección A dentro del juego, la noche se parece a la maqueta y el centro ya no se quema.
- **Coste:** unas 0,02-0,05 ms más por cuadro de dibujo y una llamada más. Con la CPU frenada x4, cerca de 1 ms más en el p95.
- **Legibilidad:** con el arte A, los enemigos difíciles de ver con daltonismo pasan de 6-21 de 37 a 0 en `noche-48`.
- **Firefox:** misma imagen que Chrome.

## Qué se comparó

| Modo (`?luz=`) | Cómo | Veredicto |
|---|---|---|
| `hoy` | Velo oscuro y luces sumadas encima de todo | Quema el centro y lava a los personajes |
| `barata` | Suelo teñido de un color y manchas de luz sumadas debajo de los personajes; sin mapa ni shader | Legible, pero el suelo parece niebla gris y el tramado hierve al andar. Queda como plan B |
| **`mapa`** | La propuesta | **Elegida** |
| `fina` | `mapa` más sombras largas que se alejan de la luz más fuerte | Más profundidad con pocos enemigos; con 48 ensucia el suelo. Mejora opcional, no base |

`fina` llevaba también una rampa de color por banda. La quité tras verla: enrojecía los caminos y ensuciaba el borde de las luces.

## Aspecto

- **1280x720 y 1920x1080:** revisados en `noche-48` y en `pelea-48`, un escenario nuevo con 4 jugadores, 48 enemigos cerca del corazón y todo maduro. Los bordes caen en píxeles del mundo en los dos tamaños.
- **Bandas:** 6 da un borde de pixel art sin escalones duros. Con 4 el tramado compite con el dibujo; con 12 apenas se nota. - **Anochecer de 3 s:** pasa por un tono de atardecer y las luces se encienden en la segunda mitad. Se ve continuo en la ráfaga. - **Con 4 jugadores juntos** sus luces se suman y el centro parece casi de día. No se quema, pero se pierde la noche.

### Hormigueo
Píxeles del suelo que cambian y vuelven atrás en tres cuadros seguidos (ráfagas de 20 cuadros, uno cada 33 ms, sin enemigos):

| | Solo se mueve la cámara | El jugador anda con su luz |
|---|---|---|
| `hoy` | 0 % | 0,03 % |
| **`mapa`** | **0 %** (también a 1080p) | **0,04 %** |
| `barata` | 0 % | 2,1 % |
| `mapa` con el tramado fijo a la pantalla (control) | 2,9 %, picos de 23 % | 0,04 % |

El control confirma que la medida detecta el fallo y que **el tramado debe ir fijado al mundo**. Una luz que respira un 6 % tampoco hormiguea (0,001 %).

## Coste

GPU real: `ANGLE (Intel, Mesa Intel(R) Graphics (ARL), OpenGL ES 3.2)`, Chrome sin ventana, limitado a 2 núcleos y con otros agentes trabajando.

**Mismo cuadro repetido 400 veces, esperando a la tarjeta** (mediana, ms). Es la medida fiable de GPU:

| | 720p | 1080p | 4K | Solo CPU, 1080p |
|---|---|---|---|---|
| `hoy` | 0,25 | 0,55 | 2,13 | 0,03 |
| `barata` | 0,26 | 0,53 | 2,15 | 0,06 |
| **`mapa`** | **0,29** | **0,57** | **2,08** | **0,06** |
| `fina` | 0,30 | 0,58 | 2,11 | 0,09 |

**Partida en marcha a 1080p** (CPU por cuadro, simulación incluida, ms):

| | p50 | p95 | p95 con freno x4 | Llamadas de dibujo |
|---|---|---|---|---|
| `hoy` | 0,21 | 0,92 | 2,8 | 3 |
| **`mapa`** | 0,26 | 0,88 | 3,8 | 4 |
| `fina` | 0,33 | 1,17 | 3,9 | 4 |

- Siempre 60 fps, también con freno.
- **Los 2,0 ms de la auditoría no son comparables:** aquí `hoy` da 0,9 porque la escena de estrés es otra. Vale la diferencia entre modos.
- **Firefox**, 1080p: 60 fps y p95 de 1,04 ms frente a 0,84 de `hoy`. No permite medir la GPU. La captura de `noche-48` difiere de la de Chrome en el 0,003 % de los píxeles.
- El freno x4 es ruidoso. En una primera tanda a 720p, con la máquina cargada por otros, `mapa` dio 6,2 frente a 3,0; no repetí ese tamaño. Los 3,8 son de la repetición a 1080p.
- El contador de GPU del navegador no sirvió en vivo: devolvía ceros. Esas columnas están en los registros, pero no las uso.

## Legibilidad

Método de `arte/herramientas/legible.py`: diferencia de color (ΔE) entre enemigo y fondo; por debajo de 20 cuesta verlo. Mismo arte y misma escena antes y después. Mediana, y entre paréntesis cuántos quedan bajo 20.

| | Normal | Protanopia | Deuteranopia | Tritanopia |
|---|---|---|---|---|
| `noche-48`, arte de hoy: `hoy` | 43 (5 de 37) | 16 (21) | 24 (14) | 25 (8) |
| … `mapa` | 52 (0) | 39 (3) | 39 (0) | 46 (0) |
| `pelea-48`, arte de hoy: `hoy` | 37 (2 de 46) | 17 (29) | 23 (17) | 36 (13) |
| … `mapa` | 56 (0) | 37 (**10**) | 42 (0) | 47 (4) |
| `noche-48`, arte A: `hoy` | 40 (0 de 37) | 28 (9) | 28 (6) | 18 (21) |
| … **`mapa`** | **61 (0)** | **49 (0)** | **49 (0)** | **37 (0)** |
| `pelea-48`, arte A: `hoy` | 34 (0 de 46) | 27 (11) | 27 (8) | 28 (13) |
| … **`mapa`** | **54 (0)** | **47 (1)** | **50 (1)** | **42 (1)** |

- **La luz no lo arregla todo:** en la pelea densa con el arte de hoy aún se pierden 10 de 46 con protanopia. Con el arte A queda 1, así que hacen falta las dos cosas.
- **Los jugadores también se ven mejor:** en `pelea-48`, de 31 a 54 con el arte de hoy y de 27 a 42 con el A.
- **El mínimo de brillo hace falta.** Si los personajes se oscurecen tanto como el suelo, con tritanopia vuelven a perderse 15 de 37.
- **`barata` empata en números.** Se descarta por aspecto y hormigueo, no por legibilidad.
- **Aviso de la calabaza:** borde contra suelo, ΔE 87 (44 con protanopia) con el arte de hoy. Con el arte A baja a 52, y a **18 con protanopia**. La comparación con `hoy` no es limpia, porque también cambié el dibujo del aviso.
- **Durante el anochecer** se ve peor que de noche: mediana 39-46 a los 1,9 s, frente a 35 en `hoy`. Con 13 enemigos no puedo decir qué tinte de atardecer es mejor.

## Reglas para el arte

1. **El color de día es el techo.** La luz solo puede oscurecer. La maqueta aclaraba hasta 1,35 veces; aquí el máximo es 1. Dibuja todo como se ve bien iluminado.
2. **De noche, el suelo sin luz queda al 27 % de rojo, 24 % de verde y 52 % de azul.** Los detalles del suelo que deban leerse a oscuras necesitan contraste de sobra.
3. **Cada entidad se entrega en dos partes:** lo que está pegado al suelo (sombra, bancal, raíces), que se oscurece, y el cuerpo, que no.
4. **Los personajes nunca bajan de `#9e92d0` como tinte.** Los amarillos pierden viveza lejos de la luz: la silueta y el contorno deben bastar.
5. **Sin halos ni luz pintada en los sprites.** La luz la pone el motor. Lo que deba brillar a oscuras (ojos, farol) va en una pieza aparte sin tinte.
6. **Avisos siempre con rojo y línea clara.** Haz la línea clara más gruesa que en la prueba (1 px): con protanopia se queda en 18.
7. **Hierba menos amarilla.** La luz cálida sobre verde da un tono ácido, ya señalado en el informe de arte.
8. **Evita tramas de puntos finas en el suelo:** se confunden con el tramado de la luz.

Los faroles ayudan al ambiente pero no a la legibilidad: sin ellos los números casi no cambian. Son una decisión de arte.

## Diseño para quien lo implemente

No portes el parche: el issue #16 cambia la estructura. Lo que importa:

1. **Cuatro capas, de abajo arriba:** suelo (paisaje, bestia, caparazón, bancales, sombras) → luz → marcas (avisos y anillos) → cuerpos, disparos y efectos.
2. **Lista de luces por cuadro.** Cada ficha declara radio, color y fuerza. Valores usados: corazón 150 px, jugador 88, farol 74, chile 52, maíz y calabaza 46, disparo enemigo 20, explosión 90 durante 0,35 s.
3. **Mapa de luz:** textura de un punto por píxel del mundo, del tamaño de la vista más 2. Su origen es la esquina de la vista redondeada hacia abajo a píxel del mundo. Se borra a negro y cada luz es un sprite suave con mezcla `screen`, así que el número de luces no añade llamadas.
4. **Rectángulo con shader y mezcla `multiply`:** lee el mapa sin suavizar, toma el canal mayor como intensidad, lo cuantiza en 6 bandas con Bayer 4x4 según la **coordenada del mundo** y mezcla entre el color de la noche (`#463e84`) y el de la luz. Se cuantiza la suma de luces, no cada una: así los bordes se funden.
5. **Tinte por personaje en CPU:** recorre las mismas luces cuando ya están todas. En la rama crea varias listas por entidad y cuadro; escríbelo sin reservar memoria, porque es lo que más pesa con la CPU frenada.
6. **De día no se dibuja nada de esto.** El anochecer es un valor de 0 a 1 en línea recta durante 3 s.
7. **Con varios jugadores,** baja la fuerza o el radio de su luz. Sin probar.

## Sin verificar

- Gráficas antiguas, Safari, móviles y zoom o pantallas de alta densidad.
- El arte A son piezas fijas, sin animación, con la cabeza y las patas de la bestia de hoy.
- Jefes, otros biomas y sus colores de noche.
- Nadie con daltonismo lo ha probado, y el umbral de 20 es el del informe de arte.
- El suelo exterior se desplaza al andar la bestia, así que su dibujo no coincide con la rejilla del tramado. No lo vi molesto, pero no lo medí.
