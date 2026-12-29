# La bestia nota lo que come

Issue #93, 29 de diciembre de 2026. Las reglas que quedaron están en [el diseño](../../docs/DISENO.md#la-bestia-nota-lo-que-come); aquí, lo que se probó. Todo son bots: nadie lo ha jugado.

## Números probados

Victorias en la dificultad alta con 1, 2, 3 y 4 jugadores. Comida es chile / calabaza; donde no se dice otra cosa, 25% más deprisa durante 4 s y 4 de vida.

| Comida y efectos | Partidas | `adaptativa` | `calabaza` | `inquieta` | |
|---|---|---|---|---|---|
| 5 / 17, sin efectos (lo de antes) | 200 | 91 87 82 84 | 87 85 33 12 | 99 93 56 37 | en solitario, esperar siempre a la inquieta ganaba más |
| 3 / 14 (partida del issue) | 200 | 81 78 68 90 | 33 40 2 8 | 59 87 34 45 | falta comida: descartado |
| 5 / 17 | 50 | 90 90 98 98 | 96 88 48 34 | 100 96 86 60 | los efectos salen gratis: descartado |
| 4 / 14 | 50 | 70 86 82 92 | 18 60 2 6 | 94 96 58 62 | mal en solitario |
| 4 / 14 y 8 de vida | 100 | 65 81 79 91 | 26 57 8 7 | 97 92 56 63 | la inquieta gana más: descartado |
| 3 / 16 y 6 s de prisa | 100 | 79 76 78 86 | 88 78 32 26 | 81 89 66 55 | más prisa no compensa la comida que falta |
| 4 / 16 | 100 | 84 88 89 88 | 90 79 37 25 | 81 93 68 64 | solo calabaza iguala a adaptarse en solitario |
| 4 / 16 y 6 s de prisa | 100 | 85 88 89 88 | 91 80 38 25 | 81 93 68 64 | igual que con 4 s |
| 4 / 16 y un 50% más deprisa | 100 | 86 89 94 91 | 91 82 46 35 | 82 95 77 74 | ayuda por igual a las reglas fijas |
| 4 / 16 y 6 de vida | 100 | 84 87 89 92 | 90 79 37 27 | 82 93 67 63 | igual que con 4 |
| 4 / 15 y 6 de vida | 100 | 84 89 84 90 | 62 73 34 11 | 74 89 78 59 | igual que con 4 |
| **4 / 15** | 200 | 86 87 86 88 | 64 67 25 11 | 73 88 74 58 | elegido |

- 2026-12-29: la comida manda mucho más que los efectos. Un punto en la calabaza movía a `calabaza` en solitario del 90 al 62%, y pasar la cura de 4 a 6 o la prisa de 4 a 6 s no movía ninguna victoria en la alta. Por eso velocidad, duración y vida se quedaron en su punto de partida, y solo cambió la comida.
- 2026-12-29: `medio` mostró lo que la prisa hace de verdad. En la normal, con 4, terminaba en 357 s en vez de en 395, antes de la cuarta noche, y ganaba el 86% en vez del 21% (sin prisa y sin tocar lo demás; 200 partidas con 4 / 16). Correr no ahorra segundos sino noches enteras.
- 2026-12-29: por eso cambiaron las noches de la normal, de 0,64 / 2,5 / 2,65 / 3,35 a 0,61 / 2,58 / 2,55 / 3,65. Con 4 jugadores es un número muy sensible: 3,35, 3,6, 3,8 y 4 daban el 74-82, 52, 35 y 25%. Las de la alta no se tocaron. Con las elegidas `medio` gana el 50, 51, 47 y 54% (1000 partidas), y las demás bandas de `verify` se midieron otra vez: las partidas duran menos (318, 318, 322 y 345 s en vez de 335, 358, 382 y 402) y con menos bajas, porque la bestia llega antes.
- 2026-12-29: `nidosYa` con 3 jugadores gana algo más que `adaptativa` (95 y 93% frente a 86 y 87, con dos semillas). Con 200 partidas entra en el azar; con las 400 juntas, ya no. Antes de estas reglas pasaba lo mismo (91 frente a 82): es que `adaptativa` tarda en abrir nidos, y queda por mirar.
- 2026-12-29: dar lo que más abunda, como antes, gana lo mismo que mirar si la bestia está herida o si sobran chiles (80 82 62 85 frente a 81 78 68 90 con 3 / 14; 87 88 86 91 frente a 87 86 88 92 con 4 / 16; 200 partidas). Tampoco sirvió esperar a que esté bien alimentada para darle el chile, ni ir a la boca solo por el efecto: perdían hasta 30 puntos en solitario o con 2, y con más no ganaban. Lo que sí decide es cuánto se guarda para la noche: darle todo el chile gana el 58, 28, 2 y 1%, y no darle nunca chile ni calabaza, el 52, 60, 66 y 31%.
- Aprendizaje: un bot al que se le prohíbe usar algo debe dejar también de plantarlo para eso. `daMaiz` ganaba el 0% porque plantaba calabazas como comida y luego no las daba.

Relacionado: [núcleo sin decisiones reales](core-loop-needs-scarcity.md).
