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

Esta tabla es de antes de que `adaptativa` y las demás supieran [cuándo dar el chile](#cuándo-dar-el-chile).

- 2026-12-29: la comida manda mucho más que los efectos. Un punto en la calabaza movía a `calabaza` en solitario del 90 al 62%, y pasar la cura de 4 a 6 o la prisa de 4 a 6 s no movía ninguna victoria en la alta. Por eso velocidad, duración y vida se quedaron en su punto de partida, y solo cambió la comida.
- 2026-12-29: `medio` mostró lo que la prisa hace de verdad. En la normal, con 4, terminaba en 357 s en vez de en 395, antes de la cuarta noche, y ganaba el 86% en vez del 21% (sin prisa y sin tocar lo demás; 200 partidas con 4 / 16). Correr no ahorra segundos sino noches enteras.
- 2026-12-29: por eso cambiaron las noches de la normal, de 0,64 / 2,5 / 2,65 / 3,35 a 0,61 / 2,58 / 2,55 / 3,65 (después, 2,57 con 2 y con 3). Con 4 jugadores es un número muy sensible: 3,35, 3,6, 3,8 y 4 daban el 74-82, 52, 35 y 25%. Las de la alta no se tocaron. Con las elegidas `medio` gana el 50, 51, 47 y 54% (1000 partidas), y las demás bandas de `verify` se midieron otra vez: las partidas duran menos (318, 318, 322 y 345 s en vez de 335, 358, 382 y 402) y con menos bajas, porque la bestia llega antes.
- 2026-12-29: la noche de 3 jugadores quedó un poco más floja que la de 2 (2,55 y 2,58) solo por ajustar cada una a su banda. Con 2,57 en las dos, `medio` gana el 50, 52, 46 y 54% (1000 partidas): se quedan iguales, que se explica mejor.
- 2026-12-29: **lo que decide es cuándo se da el chile.** La primera versión de `adaptativa` lo daba en cuanto sobraba, y ganaba lo mismo que dar lo que más abunda; de ahí salió la conclusión, equivocada, de que el momento no importa. La revisión probó otra regla: solo si la bestia va tarde para llegar antes de la noche siguiente, y si no, guardarlo para disparar. Ganaba en las ocho casillas, con la mitad de prisa.

## Cuándo dar el chile

`adaptativa` en la alta, 200 partidas por casilla. «Se guarda» es que no lo da ni cuando es lo que más abunda.

| Da el chile que sobra… | Semilla 10 | Semilla 11 | Prisa por partida |
|---|---|---|---|
| siempre (la primera versión) | 86 85 83 88 | 87 82 81 90 | 109 s |
| si llegaría en mitad de alguna noche, y no lo guarda | - | 86 82 81 91 | 104 s |
| si no llega antes de la próxima noche, por lejos que esté | 87 87 83 90 | - | 104 s |
| si llegaría en mitad de alguna noche; si no, se guarda | 94 88 90 97 | 96 94 92 92 | 64 s |
| si llegaría en mitad de la próxima; si no, se guarda | 93 89 88 93 | 96 87 91 91 | 51 s |
| **igual, con el paso que lleva en ese momento** | 93 87 88 92 | 96 86 90 91 | 51 s |
| si un chile basta para llegar antes; si no, se guarda | 93 88 86 76 | 96 83 88 84 | 45 s |

- Se eligió la penúltima porque usa solo lo que enseña la luna de la barra de la travesía: `atNightfall`, la misma función para el bot y para la interfaz. Mirar también las noches de después gana quizá algo más, pero esa cuenta no la ve ningún jugador.
- Guardar el chile pesa tanto como darlo a tiempo: la regla sin guardarlo no mejora nada.
- Con la regla escrita ya en el bot y la luna corregida, las tablas completas dan 93 87 90 91 y 96 84 89 88 (semillas 10 y 11). Ninguna regla fija gana más.
- `sinChile` (nunca chile, sí calabaza) ganaba en solitario el 97% frente al 86 de `adaptativa`; en `main`, 96 frente a 85. Ahora son 97 y 98 frente a 93 y 96: con las 400 partidas juntas, 97,5 frente a 94,5, que roza lo que explica el azar (z = 2,2; la tabla avisa desde 3,3). Con más jugadores pierde: 64 63 53 y 66 58 49.
- `nidosYa` con 3 jugadores ganaba más que `adaptativa` (95 y 93 frente a 83 y 81). Con la regla nueva quedan igual: 90 y 92 frente a 90 y 89.
- Tampoco sirvió esperar a que esté bien alimentada para darle el chile, ni ir a la boca solo por el efecto: perdían hasta 30 puntos en solitario o con 2, y con más no ganaban.
- Darle todo el chile gana el 57, 33, 2 y 0%, y no darle nunca chile ni calabaza, el 52, 63, 64 y 43%.

## Cuánto acierta la luna

La primera previsión multiplicaba el paso de ese instante por todo el tiempo que faltaba, aunque un chile dura 4 s: la movía 26 unidades y se ganaba 1. Desde el 2026-12-29 cuenta la prisa solo mientras dure, y el paso de bien alimentada solo hasta que la comida baje de 70.

Qué parte del tiempo que brilla la meta es falsa, porque la noche cae antes de llegar (100 partidas, semilla 13; sin contar las que se pierden antes de esa noche, que ninguna previsión del camino ve):

| | `adaptativa`, alta, 2 | 3 | 4 | `medio`, normal, 4 |
|---|---|---|---|---|
| El paso de ese instante | 8% | 30% | 28% | 18% |
| **Lo que dura cada cosa** | 3% | 5% | 4% | 5% |

- Lo que queda es que la bestia se quede sin comida; cualquier otra causa no llega al 0,1%.
- El precio es que se enciende algo más tarde. En la alta con 4, en 6 de las 40 que llegan de día no llega a encenderse; antes, en 1 de 31.
- El corte de los 70 no cambia cómo juega `adaptativa`: gana 92 93 87 85 con él y 92 94 87 84 sin él; con la primera previsión, 92 94 86 86 (alta, 300 partidas, semilla 12).
- La meta parpadeaba (cuatro cambios o más en dos segundos) en 31 de 500 partidas, porque el reloj llega al cliente en pasos de un cuarto de segundo. Ahora se enciende con una unidad de sobra y se apaga cuando deja de llegar: en ninguna.

## Aprendizajes

- Un bot al que se le prohíbe usar algo debe dejar también de plantarlo para eso. `daMaiz` ganaba el 0% porque plantaba calabazas como comida y luego no las daba; a `sinChile` le pasó lo mismo con el chile y bajaba, con 2 a 4 jugadores, a 35, 10 y 9%.
- Que una regla mala de `adaptativa` empate con no elegir no dice que elegir dé igual: dice que esa regla no elige. Antes de concluirlo, probar otra.

Relacionado: [núcleo sin decisiones reales](core-loop-needs-scarcity.md).
