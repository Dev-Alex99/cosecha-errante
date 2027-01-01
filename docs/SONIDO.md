# Guía de sonido: madera, cuerda y hueso

Ruidos orgánicos grabados e instrumentos acústicos, sin sonidos de máquina. El propietario escuchó este juego de sonidos y lo aprobó el 27 de diciembre de 2026.

Esta guía dice **cómo debe sonar**. Cómo se añade un sonido está en [AGENTS.md](../AGENTS.md#añadir-un-sonido); qué falta, en `pnpm sonidos`. Ningún agente puede oír: las medidas dicen si algo satura, llega tarde o tapa un aviso, no si gusta. Un sonido nuevo lo aprueba una persona.

## Carácter

| Familia | De qué está hecha |
|---|---|
| Parásitos | Chasquidos, quitina y zumbido |
| Plantas despiertas | Fibra que se rompe y arcos de cuerda que gimen |
| Planta que va a despertar | Una llamada propia de cada cultivo y, en los últimos 4,1 s, la tierra que late, con dos cuerdas que no afinan y suben. Al salvarla, las mismas cuerdas resuelven en re mayor |
| Reina del nido | Una coraza que chasquea, papel que se rasga y una garganta de dos cuerdas que nunca afinan |
| El Rescoldo | Losas de basalto que cantan al golpearlas, brasas que crujen y un horno que respira |
| El Hambre Blanca | Hielo que se raja, huesos huecos, viento entre las astas y una garganta que aspira |
| Anochecer y amanecer | Un soplo frío y los faroles, uno tras otro, cada vez más lejos. Al volver la luz, la bestia canta una nota larga que se abre |
| Pueblo | Madera contra madera y la lira. La bestia suelta todo el aire al tumbarse |
| Bestia | Bisontes de Yellowstone, bajados de tono, con contrabajo |
| Interfaz y momentos | Madera y lira, en la tonalidad de la música |
| Música | Re mayor o si menor, 80 pulsos por minuto, 16 compases (48 s). `calm`: lira, banjo, contrabajo y violonchelo. `combat`: tambores, violonchelo cortado y tuba |

De noche, `combat` y los grillos **sustituyen** a `calm` y al prado; no se suman. Con la Reina arriba, los grillos se callan; mientras está debajo del caparazón, `combat` se oye apagada, a través de él. La música cambia en el pulso siguiente (0,75 s), en 1,5 s al anochecer y en 3 s al amanecer.

## Niveles

Sonoridad ya mezclada, antes del limitador. La de un sonido corto es su máximo en 100 ms, porque la integrada no sirve por debajo de 0,4 s.

| Qué | LUFS |
|---|---|
| Aviso, antes de saber contra quién va | −14 a −18 |
| Explosión y golpe sísmico | −11 a −12 |
| Momentos: noche, amanecer, victoria, derrota | −12 a −15 |
| Disparo e impacto | −26 a −30 |
| Pasos | −33 |
| Música de calma y de combate | −22,5 y −21 |
| Ambientes | −30 |

`pnpm sonidos medir` da la de cada uno. Uno nuevo se iguala con los de su familia cambiando `gain`, no el archivo.

## El ambiente de cada bioma

Lo genera el juego (`sound/airs.ts`): 14 s que se repiten sin costura, hechos en otro hilo con el suelo del bioma. No se descarga nada.

- **Bosque:** hojas y un arroyo, encima de los pájaros y los grillos grabados.
- **Volcán:** la tierra que retumba, lava que borbotea y chasquidos. Sin pájaros ni grillos.
- **Tierras heladas:** viento que silba cuando arrecia y, lejos, hielo que tintinea. Tampoco hay pájaros.

Al llegar la frontera a donde está el jugador, uno sale y otro entra en 4 s, y la bestia llama (`onward`). `scripts/airs.test.ts` comprueba su nivel y que no salte al repetirse. Cada uno son 1,3 MB. El del bioma que queda atrás se suelta a los 10 s de dejar de verse, así que solo hay dos a la vez: el de ahora y el que viene.

## Reglas de mezcla

Los números viven en `sound/mixer.ts` y `sound/voices.ts`.

- **Un aviso contra quien escucha manda.** Suena 4 dB más alto, baja los efectos 8 dB y entra aunque no queden voces. Si va contra otro, suena 6 dB más bajo y no baja nada. Si va contra el corazón (`alarms`, en la ficha del enemigo), es de todos: suena tal cual, y baja la música.
- **Un sonido fuerte** (`ducks`) baja música y ambiente 3,5 o 7 dB, nunca los efectos.
- **Caben 24 voces.** Si no hay sitio cae la de menos prioridad.
- **Nada se repite igual:** varias tomas, nunca la misma dos veces seguidas, con el tono y el volumen algo cambiados. Una melodía no cambia de tono.
- **Lejos suena menos** y de su lado. Lo que afecta a todos (corazón, noche, amanecer) suena igual en cualquier sitio.
- **Nada pasa de −1 dB** de pico real.

## Un aviso nuevo

1. Ritmo y registro propios: se reconoce sin mirar y no se parece a los que ya hay.
2. Dura exactamente lo que dura su estado en la simulación, y acaba con el golpe.
3. Empieza de golpe: antes de 30 ms ya se oye.
4. Tiene cuerpo por encima de 450 Hz, o un móvil no lo reproduce.
5. `pnpm sonidos avisos` termina con 0. Juega catorce peleas, cinco contra la Reina, siete de ellas con 48 enemigos, y pide que cada aviso contra quien escucha supere en 6 dB a todo lo demás en al menos dos tercios de octava. **Ejecútalo también al cambiar niveles o reglas de mezcla:** `verify` solo comprueba una pelea fija.

## Descarga y memoria

Cada archivo dice en `files`, del manifiesto, en qué momento hace falta. El juego lo pide entonces y no antes, de uno en uno. Los que genera el propio juego se hacen a la vez y no retrasan ninguna descarga: en un equipo lento tardan segundos.

| Momento | Se pide | Hoy (Opus) |
|---|---|---|
| `menu` | Con el menú ya dibujado, para no retrasarlo: lo que suena en él y en los primeros segundos | 87 kB |
| `game` | Al entrar en una partida: lo que suena antes de la primera noche y durante ella, sin la música. Primero `harvest`: cosechar, recoger y dar de comer, que no se oyen hasta que algo madura | 394 kB |
| `day` | De día, y desde la mitad de la noche | 544 kB |
| `night` | De noche, y desde la mitad del día: 30 s antes | 558 kB |
| `end` | Cuando a la bestia le queda menos del 90% de la vida o menos de 30 de comida, o ha andado el 90% del camino. También se generan entonces los del árbol del final (`sound/tree.ts`), que ocupan 0,7 MB de memoria | 73 kB |
| `boss` y `fury`, `ember`, `hunger` | En el paso donde espera ese jefe: la Reina, con su vestido y sin él, el Rescoldo y el Hambre Blanca. Se sueltan en el pueblo. Los de la Reina se piden otra vez cuando vuelve, en cuanto el jefe de antes ha acabado de caer: nunca hay los de dos a la vez | Nada: los genera el juego, y desde entonces ocupan 3,3, 2,7 y 2,6 MB de memoria. Los de la Reina tardan 0,2 s en hacerse, y ella sale a los 3,8 s del falso amanecer. Si no llegan a tiempo, no suenan: nada se oye tarde |
| `return` | En el último paso: lo que suena en el falso amanecer, antes de que salga la Reina | Nada: los genera el juego, y ocupan 0,4 MB |
| `entrance` | Solo si se cuenta la escena de entrada, y se suelta al acabar | Nada: los genera el juego |
| `hill` | Con `entrance`, y otra vez a la vez que `end`, para las dos escenas del final | Nada: los genera el juego |
| `village` | Desde que se abre el paso hacia el pueblo. Se suelta al mediodía siguiente de salir de él | Nada: los genera el juego, y ocupan 1 MB de memoria |

| Qué | Límite | Hoy (Opus) |
|---|---|---|
| Lo de la primera noche: `menu` y `game` | 500 kB | 481 kB |
| Una partida corriente: todo menos `boss` y `village` | 1.700 kB | 1.656 kB |
| Lo que solo oyen algunas partidas: `boss` | 0 kB, hasta que el propietario ponga uno | 0 kB |
| En memoria, en el peor momento: el anochecer, con los cuatro bucles, los dos ambientes que puede haber y las 24 voces más largas a la vez | 60 MB | 55,6 MB |

- **Qué va antes:** si faltan varios, el orden de la primera tabla. De la música, primero la que toca: quien entra de noche pide `night` antes que `day`.
- **Un momento nuevo** se añade en `OCCASIONS` (`sound/sounds.ts`) y dice cuándo llega en `sound/occasions.ts`. Un archivo sin momento hace fallar `verify`. Dos partes del código pueden traer sonidos para el mismo momento, como la cebolla y la guía para `game`: cada una va en su propio archivo de memoria, y se hacen y se sueltan a la vez.
- **Lo que falla** deja pasar a los demás y se pide otras dos veces. Si tampoco llega, tiene otros tres intentos en cada mediodía, anochecer, medianoche y amanecer, al empezar otra partida y cuando vuelve la conexión.
- **Un bucle que llega tarde** entra poco a poco, en su pulso y por donde iría. Con la partida en pausa, no se oye hasta que sigue.
- **Mientras un sonido grabado no llega,** se oye el que genera el juego, si lo hay.
- **Los bucles van cortados en partes** de unos 5 s y solo hay dos descodificadas a la vez: 4,4 MB cada bucle. `pnpm sonidos partir` los corta sin recodificarlos; cada corte añade entre 1 y 2 kB a la descarga.
- **Los sonidos cortos se guardan a 16 bits,** como en un CD, y se pasan a los 32 que pide el navegador al sonar: 0,1 MB por segundo guardado. Se generan y descodifican enteros antes de que hagan falta; un aviso no espera a nada.
- **Un sonido nuevo largo cuenta dos veces:** guardado y, si está entre los 24 más largos, sonando. `pnpm sonidos medir` dice cuánto ocupa cada parte.
- **No se recodifica a menos calidad** para cumplir una cifra: es la que se aprobó.

## Fuentes

El repositorio es público: subir un archivo es redistribuirlo. Cada grabación usada está en [`licencias.csv`](../packages/client/src/sound/set/licencias.csv), con su autor, origen y licencia.

| Fuente | ¿Vale? | Por qué |
|---|---|---|
| Instrumentos de [sfzinstruments](https://github.com/sfzinstruments) y [VSCO 2 CE](https://github.com/sgossner/VSCO-2-CE) | Sí | CC0, con el archivo de licencia en cada repositorio |
| [Yellowstone, National Park Service](https://www.nps.gov/yell/learn/photosmultimedia/soundlibrary.htm) | Sí | Dominio público. Piden que se les nombre: están en los créditos del menú |
| Wikimedia Commons, solo dominio público o CC0 | Sí | Se mira la ficha de cada archivo |
| Kenney, OpenGameArt, BigSoundBank y Freesound, solo lo CC0 | A mano | No permiten descargas automáticas: una persona los baja |
| Ninja Adventure y Tallbeard | A mano | CC0; música alternativa |
| Sonniss GDC y Pixabay | No | Dejan usarlos en un juego, pero no redistribuir el archivo |
| CC BY y CC BY-SA | No | Obligan a atribuir o a compartir igual |
| Generado por IA o de origen dudoso | No | Nunca |
