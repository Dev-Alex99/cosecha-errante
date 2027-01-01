# La cebolla y el semillero

Issue #236, 31 de diciembre de 2026. Las reglas que quedaron están en [el diseño](../../docs/DISENO.md#la-cebolla-lo-que-se-elige-en-casa); aquí, lo que se probó. Todo son bots: nadie lo ha jugado.

## Qué se buscaba

Un cuarto cultivo que cambie cómo se juega y no dé fuerza. Se propusieron tres: la cebolla, que frena y prepara; el nabo y la judía. Los dos últimos están escritos en #241.

El objetivo, en la alta y con 200 partidas por casilla: la media de cada trío con cebolla, de 1 a 4 jugadores, a 8 puntos o menos de la del trío de siempre, y ninguna casilla a más de 15. Antes se pidieron 12 puntos en cada casilla, pero el trío de siempre ya va del 65 al 77 % según cuántos jueguen.

## Por qué el hambre va más lenta y no se para

La primera versión quitaba el hambre durante 6 s, hasta 24 seguidos.

- `lloraAlAnochecer` (todas las cebollas justo antes de la noche) gana el 21 % como mucho jugando solo y nunca en equipo; `lloraSinParar` (una tras otra toda la noche), el 1 % como mucho. Encadenarlas no era el problema.
- Con 4 s a mitad de hambre los tres tríos seguían ganando de más, pero se nota al mirar; con 2 s sin hambre apenas se veía.
- Con el hambre a la mitad, la barra ya no se para y vuelve a avisar de que le queda poco, aunque llore.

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
