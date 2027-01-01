# La cebolla y el semillero

Issue #236, 31 de diciembre de 2026. Las reglas que quedaron están en [el diseño](../../docs/DISENO.md#la-cebolla-lo-que-se-elige-en-casa); aquí, lo que se probó. Todo son bots: nadie lo ha jugado.

## Qué se buscaba

Un cuarto cultivo que cambie cómo se juega y no dé fuerza. Se propusieron tres: la cebolla, que frena y prepara; el nabo y la judía. Los dos últimos están escritos en #241.

El objetivo, en la alta: la media de cada trío con cebolla, de 1 a 4 jugadores, a 8 puntos o menos de la del trío de siempre con dos semillas juntas, y ningún trío que le gane, fuera del azar, en tres tamaños de equipo o más. Antes se pidieron 12 puntos en cada casilla, pero el trío de siempre ya va del 59 al 77 % según cuántos jueguen y con qué semilla.

## Por qué el hambre va más lenta y no se para

La primera versión quitaba el hambre durante 6 s, hasta 24 seguidos.

- `lloraAlAnochecer` (todas las cebollas justo antes de la noche) gana el 21 % como mucho jugando solo y nunca en equipo; `lloraSinParar` (una tras otra toda la noche), el 1 % como mucho. Encadenarlas no era el problema.
- Con 4 s a mitad de hambre se nota al mirar; con 2 s sin hambre apenas se veía. Pero los tres tríos seguían ganando de más, y de ahí salió el 20 % de ahora.
- Con menos hambre en lugar de ninguna, la barra ya no se para y vuelve a avisar de que le queda poco, aunque llore.

## Cuánto pesa cada cosa

Base: 4 s a mitad de hambre y 6 de comida. En cada fila se quita una sola cosa. Victorias en la alta con 1, 2, 3 y 4 jugadores, 200 partidas por casilla, ±7. `adaptativa`, con el trío de siempre, gana el 77 70 65 75: 72 de media.

| Sin… | Sin maíz | Sin chile | Sin calabaza | Media |
|---|---|---|---|---|
| nada | 73 67 83 95 | 94 90 97 98 | 74 86 95 93 | 87 |
| el daño de la nube | 51 32 49 75 | 68 54 80 69 | 38 62 62 50 | 57 |
| el golpe de más a quien llora | 58 32 36 80 | 85 52 82 62 | 58 80 88 81 | 66 |
| el alivio del hambre | 59 57 60 78 | 62 83 79 72 | 50 81 63 48 | 66 |
| el riego | 78 34 31 81 | 84 68 88 90 | 73 85 91 93 | 75 |
| la regla de la coraza | 70 70 84 93 | 94 48 72 32 | 78 87 90 91 | 76 |
| la mitad de la comida (3) | 63 69 82 92 | 81 86 94 92 | 63 91 92 95 | 83 |
| el freno | 66 72 83 93 | 91 88 96 93 | 81 91 90 93 | 86 |
| el freno a los jefes | 76 67 79 95 | 91 88 97 95 | 67 89 94 95 | 86 |

- **Lo que más pesa es que la nube mata por sí sola,** y el Llanto se pensó para preparar. Frenar, que es lo que se ve y lo que se quería, no mueve las victorias de los bots.
- **La regla de la coraza** es lo que deja ir sin chile al Rescoldo: quitarla hunde ese trío en equipo y apenas toca a los otros dos.
- **Quitar algo entero no sirve:** lo que arregla un trío hunde otro.

## Cómo se eligieron los números

Se probaron unos sesenta juegos de números en seis tandas, todos en la alta.

1. **Recortar solo el daño de la nube no basta.** Con `TEARS.stings=0` y lo demás igual, el trío sin chile seguía 13 puntos por encima del de siempre y el de sin maíz ya estaba 4 por debajo.
2. **El alivio del hambre pesa en los tres.** Quitado del todo (con `stings=9`, `crust=30` y 8 de comida), los tres quedan entre 8 y 11 puntos por debajo, y con 4 jugadores los tríos sin chile y sin calabaza ganan el 41 y el 39 %. Por qué se nota más con 4 no se ha medido.
3. **La coraza baja sobre todo al trío sin chile.** De `crust=10` a `30`, ese trío pasa del 88 al 78 % de media, y los otros dos pierden unos 2 puntos. Entre 20 y 25 no se vio diferencia.

En la última tanda, los siete juegos de números tenían la media de cada trío a 8 puntos o menos, y el azar no los distingue: el elegido es uno de ellos, no el mejor. Con 25, una bomba le hace daño al Rescoldo cerrado y un grano de maíz no.

**Elegido:** `stings` 9, `exposes` 1.4, `crust` 25, 7 de comida y un 20 % menos de hambre. Se eligió con la semilla 2 y se confirmó con la 3, que no se había usado; 300 partidas por casilla en cada una.

| Trío | Semilla 2, con 1, 2, 3 y 4 | Semilla 3 | Media, contra el de siempre |
|---|---|---|---|
| El de siempre | 73 70 67 76 | 76 67 66 75 | |
| Sin maíz | 70 61 61 84 | 68 57 68 79 | -2,5 y -3,0 |
| Sin chile | 83 70 82 63 | 85 70 83 70 | +3,0 y +6,0 |
| Sin calabaza | 57 80 78 72 | 68 83 78 71 | +0,3 y +4,0 |

- **Ninguno gana al de siempre en tres tamaños.** Con las dos semillas juntas, el de sin chile le gana con 1 y con 3, el de sin calabaza con 2 y con 3, y el de sin maíz, por poco, con 4.
- **Queda una casilla por encima de 15:** sin chile y con 3 jugadores, +16. Se acepta: ahí el que flojea es el trío de siempre, y eso va en #307.
- **Sin maíz, una pareja lo tiene más difícil:** 61 y 57, contra 70 y 67 del de siempre, y con el pueblo entero 57 contra 77. Las tres veces sale por debajo. Con los demás tamaños la diferencia es menor o cambia de signo. Se acepta: gana más de la mitad.
- **Y a un equipo de cuatro le va mejor:** 84, 79 y 83, contra 76, 75 y 76. Con la semilla 0 y 400 partidas por casilla la distancia es mayor, 83 contra 69; la media de los cuatro tamaños se queda a 2 puntos de la del de siempre (68 y 70). Queda junto a #307 para la medida final, #108.
- **Encadenar cebollas no compensa.** Con 200 partidas por casilla, `lloraAlAnochecer` y `lloraSinParar` no ganan ninguna, y `noRiega`, entre el 1 y el 15 %. `ahogaJefes` gana 65 81 84 74, y su mismo trío sin encadenar nubes (`sinLlevarCalabaza`), 66 85 78 70: la diferencia cabe en el azar.
- **Las lágrimas no tumban solas a la Reina.** `soloLlora`, que en cuanto hay un jefe solo le echa cebollas, no pasa de la primera etapa en ninguna de 800 partidas, igual que `noDispara`. Le quitan el 3,5 % de la vida, pero ese bot no la persigue y solo la tiene llorando el 12 % del tiempo. `ahogaJefes`, que sí, la tiene llorando el 34 % y le quitan el 13 %.
- **Los jefes caen antes sin chile o sin calabaza:** la Reina del bosque en 48 s en lugar de 52, y la que vuelve en 80 en lugar de 98. Se acepta: sigue siendo una pelea larga.

## Con el pueblo entero

Granero en 3, mirador y taller levantados; 200 partidas por casilla en la alta, semilla 3.

| Trío | 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| El de siempre | 77 | 77 | 75 | 76 |
| Sin maíz | 74 | 57 | 64 | 83 |
| Sin chile | 84 | 79 | 84 | 61 |
| Sin calabaza | 68 | 84 | 88 | 76 |

Con #268 dentro y el taller en 2, la misma medida:

| Trío | 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| El de siempre | 73 | 69 | 67 | 82 |
| Sin maíz | 70 | 57 | 68 | 81 |
| Sin chile | 84 | 82 | 83 | 77 |
| Sin calabaza | 59 | 84 | 88 | 79 |

Los tres cumplen la regla de abajo, pero alguno sí gana al de siempre fuera del azar en una o dos casillas: sin calabaza, con dos y tres jugadores, y sin chile, con tres. Ahí el que flojea es el trío de siempre (#307).

### Con los bots que llegan (#307)

El 1 de enero de 2027, con los bots que ya saben hasta dónde llega su llama, en la alta y con 200 partidas por casilla:

| Trío | 1 | 2 | 3 | 4 | media |
|---|---|---|---|---|---|
| El de siempre | 80 | 64 | 68 | 71 | 71 |
| Sin maíz | 82 | 70 | 67 | 79 | 75 |
| Sin chile | 84 | 67 | 85 | 65 | 75 |
| Sin calabaza | 72 | 82 | 81 | 71 | 77 |

- **Con cuatro y sin maíz la ventaja baja de 18 puntos a 8,** con las mismas semillas. En parte puede ser azar: cada casilla tiene un margen de unos 6.
- **Con tres y sin chile sigue en 17.** Se creía que ahí el trío de siempre flojeaba por la llama, y no era eso: sin ese fallo la distancia es la misma. Lo que se ha averiguado está [más abajo](#tres-sin-chile-qué-explica-la-ventaja).
- **Con dos y sin calabaza hay otra igual de grande:** 82 contra 64, +18. Por qué pasa no se ha mirado.

## Tres sin chile: qué explica la ventaja

El 1 de enero de 2027. La sospecha era que la cebolla puede demasiado contra las Reinas. Es verdad a medias: explica unos 10 puntos de 22.

Se quitaron las lágrimas a una sola clase de enemigo, con un bot que lo sabe. Tres jugadores en la alta, con las mismas 200 semillas (de la 1 a la 200) en cada fila:

| | Gana | Contra el trío sin chile tal cual | Pasa la tercera etapa, de las veces que llega |
|---|---|---|---|
| El de siempre | 61 | -22 ±9 | 67 |
| Sin chile | 83 | | 90 |
| Las Reinas no lloran | 73 | -10 ±8 | 80 |
| El Rescoldo y el Hambre Blanca no lloran | 22 | -61 ±7 | 38 |
| Los parásitos y las plantas despiertas no lloran | 0 | -82 ±5 | 0 |

- **Aun sin esas lágrimas, la última Reina le hace menos daño a la bestia:** le quita 41 de vida de media, contra 82 con el trío de siempre. Con lágrimas, 15.
- **Pista abierta: el trío de siempre pasa más hambre.** En la tercera etapa, el hambre le quita a la bestia 92 de vida, contra 64 sin chile, lloren o no las Reinas. No se sabe por qué. Lo primero que habría que descartar es el 20 % menos de hambre que da la cebolla.

### Los números que se probaron

En la alta, con la semilla 0 y 200 partidas por casilla. En cada fila cambia un solo número; victorias con 1, 2, 3 y 4 jugadores. La cebolla no cambia al trío de siempre, que gana el 80 64 68 71.

| | Sin maíz | Sin chile | Sin calabaza | Distancia con tres y sin chile |
|---|---|---|---|---|
| Como está | 82 70 67 79 | 84 67 85 65 | 72 82 81 71 | 17 |
| `TEARS.boss` de 0.6 a 0.8 | 75 64 61 70 | 86 67 78 61 | 71 84 81 71 | 10 |
| `TEARS.exposes` de 1.4 a 1.25 | 77 51 50 75 | 86 50 75 59 | 72 87 76 70 | 7 |
| `TEARS.stings` de 9 a 7 | 75 67 64 73 | 83 72 83 71 | 69 85 80 71 | 15 |
| `TEARS.tires` de 240 a 150 | 72 61 58 76 | 88 65 81 59 | 72 84 78 66 | 13 |
| `onion.food` de 7 a 6 | 74 61 67 77 | 83 73 81 65 | 69 79 86 70 | 13 |

- **`exposes` es el único que baja de 8,** y hunde a las parejas: sin maíz pasan del 70 al 51 %, y sin chile, del 67 al 50. A tres sin maíz también los baja del 67 al 50.
- **`boss` se lo cobra al trío sin maíz,** que pierde entre 6 y 9 puntos en los cuatro tamaños. Con la semilla 1 solo le quita 3 puntos al de sin chile, no 7: parte de la primera medida era azar.
- **`stings`, `tires` y la comida** dejan al trío sin chile entre el 81 y el 83 %.
- **Ninguno acerca a las parejas sin calabaza,** que siguen entre el 79 y el 87 %.

También se probó la vida de la última Reina con tres jugadores (`toughness`, en `last-queen.ts`), que es mayor que con dos o con cuatro. Solo con tres:

| | El de siempre | Sin maíz | Sin chile | Sin calabaza | Distancia sin chile | Qué estropea |
|---|---|---|---|---|---|---|
| 1.35, como está | 68 | 67 | 85 | 81 | 17 | |
| 1.25 | 74 | 73 | 88 | 81 | 14 | Deja a `adaptativa` a un punto de su tope, 75 |
| 1.15 | 78 | 82 | 89 | 81 | 11 | `adaptativa` se pasa de su tope |

**La mejor combinación tampoco llega.** `boss` a 0.8 y la Reina a 1.25, con la semilla 1, bajan la distancia de 19 a 11: el de siempre pasa del 65 al 71 %, y el de sin chile, del 84 al 82. No se midió con 1, 2 y 4 jugadores. Ninguno de estos cambios se probó en la normal.

**Se deja como está,** por decisión de quien coordina el trabajo. Son tríos distintos, no una regla fija, y quien renuncia al chile ya tarda más con el Rescoldo. La regla de abajo sigue pidiendo 8 puntos a la media de los cuatro tamaños, no a cada uno, y ahí el trío sin chile está 4,5 por encima.

## Qué se le pide a un trío, y quién lo cambió

El 1 de enero de 2027, quien coordina el trabajo cambió lo que `pnpm equilibrio` y `pnpm objetivos` piden a los tríos. Hasta entonces fallaban en cuanto uno ganaba a `adaptativa` en una sola casilla, como cualquier regla fija. Pero llevar cebolla es una elección, no una regla: que a un equipo de cuatro le vaya mejor sin maíz y a una pareja peor es lo que se buscaba.

Ahora falla, siempre fuera del azar, si se cumple una de estas tres:

- La media de los cuatro tamaños se aparta más de 8 puntos de la del trío de siempre, hacia cualquier lado.
- Gana al de siempre en tres tamaños de equipo o más.
- En uno solo le gana por más de 15 puntos. Sin este tope, la media taparía un trío que arrasa con cuatro jugadores y se hunde con dos.

`objetivos` juega para los tríos 200 partidas, no 50 como para las reglas fijas: con 50, el azar explica unos 13 puntos en una casilla, casi todo el tope.

Ese día cambió también la comparación entre los dos órdenes de los biomas, para todos los bots. Había suspendido a `medio` en la alta por 5 partidas contra 3. Ahora pide 50 en cada orden, con las que el azar explica hasta 19 puntos, menos del doble del tope de 10; con menos dice «sin datos suficientes», que no aprueba ni suspende.
