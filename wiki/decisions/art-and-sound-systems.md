# Sistemas de arte y sonido (capa 4)

Los sistemas (issues #37, #38, #39 y #46) se hicieron para servir con cualquier estilo. El estilo y los sonidos los elige el propietario; el 26 dic 2026 aún no había respondido y la pieza de referencia (issue #40) esperaba por eso. Respondió el 27: [estilo A y sonidos grabados](art-and-audio-priority.md).

## Clips (`2423f4c`, PR #45)

- 2026-12-26: un dibujo es un archivo de TypeScript con una letra por píxel: un agente lo escribe, lo compara en un diff y lo compone con funciones. También vale una hoja PNG.
- 2026-12-26: el atlas se sube al repositorio y CI compara sus bytes. Para que salga igual en cualquier máquina, el codificador WebP va en WebAssembly, con versión fija y sin SIMD.
- 2026-12-26: los golpes se anclan al tick de la simulación y no a la duración del clip, para que el golpe se vea cuando ocurre aunque cambie el dibujo.
- 2026-12-26: la garrapata animada es provisional y no decide el estilo.

### Garrapata y maíz acabados (issue #67)

- 2026-12-28: se dibujan con un pincel (`art/sketch.ts`), no letra a letra. Con una letra por píxel, cada fotograma de un cuerpo de 40 px se escribe entero y el volumen cambia de uno a otro; con una función por cuerpo solo cambia la postura.
- 2026-12-28: un enemigo que avisa mira a su víctima. Antes miraba siempre hacia donde andaba, y el maíz despierto, que dispara retrocediendo, lo hacía de espaldas.
- 2026-12-28: el atlas se codifica con `method` 4 y no 6. Con 214 fotogramas el 6 tardaba 2 s aquí y más de 5 en CI; el 4, 18 ms, y el archivo sale 86 bytes más pequeño.
- 2026-12-28: cómo se ve el final de una planta está en la ficha del cultivo (`endings`) y no en la del suceso, porque el suceso es el mismo para todos.

### Granjero acabado (issue #68)

- 2026-12-28: las piernas son una capa aparte. Se dispara cada 267 ms mientras se anda, y con el cuerpo entero en cada gesto los pies patinaban.
- 2026-12-28: la forma de cada jugador es un hueco en el dibujo (`mark`) que rellena el juego. Dibujarla en cada fotograma cuadruplicaba los clips.

### Parásitos y nido (issue #76)

- 2026-12-28: el nido fue primero un montón de bandas con punta y parecía un excremento. Ahora es una cúpula con chimeneas. Mira la silueta sola antes de seguir.
- 2026-12-28: `clip` de un suceso puede depender de su dato, como el sonido: la piedra que rebota en un nido y la que le hace daño se ven distintas.

### Cultivos, bestia y corazón (issues #77, #78 y #79)

- 2026-12-28: la cabeza de la bestia es un solo dibujo; ojo y mandíbula son otras capas que se mueven encima. Sus diez clips ocupan unos pocos kB: dibujada entera en cada fotograma, no cabía en la descarga.
- 2026-12-28: la llamarada era una nube de partículas que no decía hasta dónde quema. Ahora son lenguas de fuego repartidas por el cono de verdad (`spots`).
- 2026-12-28: el corazón fue primero un fruto con rabo y hojas, y se leía como una manzana. Lo que lo hace corazón es la hendidura y la punta.
- 2026-12-28: los movimientos de la interfaz no usan `opacity` ni `translate`. El aviso de conexión nacía transparente y perdía su sitio: `style.css` ya lo centra con `translate`.
- 2026-12-28: pintar los dibujos se abarató un 30% porque su prueba no cabía en 5 s en CI: un boceto solo recorre lo que tiene pintado.

### Suelo, caparazón y faroles (issue #69)

- 2026-12-28: la hierba, los caminos, las placas, las patas y el terreno los pinta el código al empezar (unos 60 ms) y no se descargan. Matas, flores, piedras y raíces sí son dibujos, estampados una vez sobre el caparazón.
- 2026-12-28: el ruido de la hierba se curva con otro ruido. Sin eso, los bordes seguían la cuadrícula y se veían rectos.
- 2026-12-28: con 422 kB de descarga inicial no se tocó el límite (420). El índice del atlas guarda diferencias y no los sitios (−3 kB) y Pixi ya no trae sucesos, DOM ni accesibilidad (`skipExtensionImports`, −15 kB). Quedó en 404.

### El arte llega por partes (issue #96)

- 2026-12-29: cuatro partes, en el orden en que hacen falta: `start`, `day` (garrapata y langosta: un nido se abre a los pocos segundos), `awakened` (la primera planta puede despertar a los 43 s) y `night`. El arte del principio baja de 107 a 62 kB.
- 2026-12-29: van una detrás de otra y no a la vez, para que lo que hace falta antes no comparta la red. La que falla o no termina en 20 s deja pasar a las demás y se vuelve a pedir después, con las esperas de los sonidos.
- 2026-12-29: la figura que sustituye a un dibujo sale de los propios dibujos (caja, sombra y color del primer fotograma) y no se declara. En gris no servía: un disparo enemigo parecía otro bicho.
- 2026-12-29: añadir un dibujo cambiaba píxeles de casi todos los escenarios, porque mueve a los demás en el atlas. Eran dos redondeos que dependían de ese sitio: cuerpos a medio píxel (`crisp`) y lecturas justo en el borde entre dos puntos del atlas (`INSIDE`). Hacen falta los dos arreglos; `contra.test.ts` lo vigila. Sin tarjeta gráfica, y con una escala que no sea entera, ningún margen bastó (se probaron 1/1024, 1/256 y 1/64): en CI la prueba usa escala entera. Desde entonces, un `DISTINTO` hecho con tarjeta en `pnpm ver --contra` es un cambio de verdad.
- 2026-12-29: Pixi quita de la tarjeta gráfica lo que no se ve en un minuto. Con las partes eso sería un tirón al volver la primera avispa, así que los atlas no se quitan nunca (`autoGarbageCollect`).
- 2026-12-29: `Image.decode()` da por buena en Chrome una imagen cortada, incluso al 50%, y luego la tarjeta gráfica pinta rectángulos negros. `createImageBitmap` la rechaza en Chrome y en Firefox, y por eso se comprueba con él antes de usarla.
- 2026-12-29: los archivos se guardan para siempre (`immutable`), así que volver a pedir uno dañado daba el mismo. Desde el segundo intento, dibujos y sonidos se piden sin la caché.
- 2026-12-29: un dibujo que se dio por perdido se vuelve a pedir al empezar otra partida y cuando vuelve la conexión, con el mismo límite cada vez ([desde el #97, también en cada cambio de momento](#el-sonido-llega-por-partes-issue-97)). Si ya no existe en el servidor, el juego lo dice una vez, cuando ningún menú lo tapa, y no se detiene.
- 2026-12-29: la figura sencilla pasó de un óvalo a la silueta del dibujo. Con óvalos, el chile y el maíz se confundían con deuteranopia. Se agacha mientras avisa: sin eso, casi ningún golpe se veía venir.
- 2026-12-31 (#290): un clip puede ir en otra parte que su entidad (`pack` en el clip). Con eso pasa a `day` lo que solo ocurre por culpa de un enemigo o de un nido: golpes, caer y levantarse, plantas devoradas y el nido que revienta. Solo lo que ocurre una vez: de lo que dura se vería la silueta, y el empaquetador lo rechaza.
- 2026-12-31: se quedan en `start`, aunque tarden en salir, las plantas inquietas (2,1 kB), ayudar a levantarse (1,3), el corazón débil (0,6) y la pena al perder (0,5): quien entra en una partida empezada vería su silueta. La cosecha (unos 3) se queda porque la escena de entrada cosecha en el primer segundo. Abrir un bancal (1,3) se ve en la sala.
- 2026-12-31: callejón sin salida, ordenar de otra manera los dibujos dentro del atlas. Con cinco órdenes y cinco anchos, `start` bajaba como mucho 0,6 kB de 58,4 y su índice crecía casi lo mismo.

## Luz (`c6463cb`, PR #44)

- 2026-12-26: se probaron cuatro formas en una rama aparte; el [informe](../../docs/arte/luz-nocturna.md) dice por qué ganó el mapa de 6 bandas. La barata empataba en legibilidad y se descartó por aspecto y hormigueo.
- 2026-12-26: callejón sin salida, sumar las luces. Con cuatro jugadores juntos, el 53% del suelo a su alrededor parecía de día; contando solo la más fuerte, el 23%.
- 2026-12-26: la luz no arregla los dibujos. De día, con protanopia, costaba ver a 16 de 37 enemigos; de noche, el chile despierto siguió siendo el peor con las seis luces que se probaron para él. Quedó para el arte.
- 2027-01-01: **el lomo de la avispa es claro** (issue #300). Al anochecer en el bosque, quien no ve el azul confundía su violeta con el suelo: hasta 12 de 16 avispas difíciles de ver, y ninguna ahora. Se cambió el dibujo y no el cielo ni el límite: el cielo del anochecer acababa de ajustarse (#259) y lo que fallaba era un solo cuerpo. Tres momentos sueltos no bastaban para verlo, porque depende del trozo de suelo que tenga debajo: por eso `pnpm luz` las mide repartidas por todo el caparazón.

## Sonido (`3bd34c2`, PR #48)

- 2026-12-26: un aviso contra quien escucha baja los efectos 8 dB y no los 5 de la especificación. En una pelea de 48 enemigos, con 5 se distinguían 16 de 26 avisos; con 8, 23. Con 10 serían todos, pero cada aviso hundiría la pelea.
- 2026-12-26: el azar del sonido se separó de `Math.random`. Un sonido gastaba un número y movía las partículas de todas las capturas.
- 2026-12-26: el formato se elige descodificando 20 ms de Opus, no por el nombre del navegador.
- 2026-12-26: los sonidos grabados de prueba no se subieron. Adoptarlos obliga a decidir antes la descarga (1.651 kB frente a 800) y a bajar la memoria (89,5 MB de un límite de 90): cifras y opciones en los issues #39 y #40.

### Adoptar los grabados (issue #66)

- 2026-12-27: el propietario mantuvo la calidad y cambió el límite único de 800 kB por 500 para la primera noche y 1.700 en total. La memoria bajó de 89,5 a 48,4 MB sin recodificar: los bucles se cortan en partes de 8 s y solo hay dos descodificadas a la vez.
- 2026-12-27: un aviso contra quien escucha pasó de sonar 2 dB más alto a 4. En 15 peleas, 9 de 323 no destacaban: seis lo hacen con esos 2 dB, y tres eran de garrapatas que murieron antes de golpear, que ya no se cuentan. Bajar más la música no arreglaba ninguno: los tapaba la suma de muchos sonidos.
- 2026-12-27: las primeras seis peleas elegidas para medirlo daban 92 de 92, y con otras nueve aparecieron los fallos. `pnpm sonidos avisos` juega ahora aquellas donde fallaba.

### Los que faltaban (issue #70)

- 2026-12-28: 23 sonidos generados cubren los 57 huecos, sin descarga. El propietario aún no los ha oído.
- 2026-12-28: andar no suena. El estado empieza cada vez que acaba otra cosa y, con 48 enemigos, taparía los avisos.
- 2026-12-28: cada toma se fabrica en su propio `OfflineAudioContext`. En uno solo, todos los osciladores trabajaban lo que dura el archivo entero: 840 ms cada vez que se abría el juego.
- 2026-12-28: el mezclador guardaba cada sonido acabado hasta que empezaba otro. `medir` cuenta ahora la memoria tras cortar los que suenan: siguen el reloj real, y veinte reinicios caben en uno solo.

## Gestos (`2b70b05`, PR #52)

- 2026-12-26: lo que hace un jugador viaja en su estado, con los ticks que lleva, y no como suceso. Así lo ve también quien se perdió el instante, a cambio de que de un compañero solo llegue lo último que hizo.
- 2026-12-26: lo que se deduce de comparar dos snapshots no se añadió a la red.
- 2026-12-26: el gesto propio empieza al pulsar y se deshace si el servidor no lo hizo. Con cortes de red de 400 ms se deshicieron 14 de 1500; con hasta un 2% de pérdida, ninguno.
- 2026-12-26: las tablas de lo que falta crecieron al terminar (estados sin animación, de 63 de 68 a 137 de 146). No era un retroceso: antes no se veía.

Relacionado: [prioridad de arte y audio](art-and-audio-priority.md), [contenido por piezas](content-as-pieces.md), [lo que nunca se probó](../environment/never-tested.md).

### El sonido llega por partes (issue #97)

- 2026-12-29: cada archivo dice en qué momento hace falta. Antes se pedían los siete al entrar en una partida: 1.678 kB, se usaran o no. Ahora, quien se va antes de la mitad del primer día descarga 1.011, y quien se va en la primera noche, 1.559 si aún no se ha pedido `end`. Suele haberse pedido: en 77 de 91 partidas de bots que pasaron de la primera noche.
- 2026-12-29: **quien pierde en la primera noche descarga lo mismo que antes.** El issue pedía que fuera menos, pero `later` trae el sonido de la derrota, que no tiene sustituto generado, y las músicas del día y de la noche ya han sonado. Se prefirió que la derrota suene.
- 2026-12-29: `start`, `night` y `later` llevan trozos que ninguna toma usa: 93 de 559 kB en Opus, y 9,2 de los 22,4 s de `later`. Quitarlos sin recodificar es la forma de bajar esa cifra y de hacer sitio al jefe. No se hizo: los archivos los aprueba el propietario.
- 2026-12-29: los umbrales de `end` salen de 336 partidas de bots, 241 perdidas, algunas con todos quietos: desde que se cruza uno hasta la derrota pasan al menos 7,2 s, y hasta que la bestia se para de hambre, 8,3. Con media vida y 20 de comida eran 2 y 5,5.
- 2026-12-29: lo que espera para volver a pedirse lleva su propio plazo (`Later`). Con uno común, lo que la partida necesitaba de pronto esperaba hasta 8 s por un archivo que había fallado.
- 2026-12-29: un sonido tiene 60 s para llegar y un dibujo, 20. Con 20, por debajo de 18 kB/s (25 en AAC) la música se cortaría a medias y se volvería a pedir entera.
- 2026-12-29: lo que se dio por perdido, sonido o dibujo, tiene otros tres intentos en cada mediodía, anochecer, medianoche y amanecer, y al volver a la sala. Antes solo los tenía al empezar otra partida o con el suceso `online` del navegador (los dibujos, también al volver a la sala), y `online` no salta si lo que cae es el servidor: un corte de unos 10 s podía dejar el resto de la partida sin música de noche. El anochecer cuenta porque lo que se pierde a mediodía hace falta 30 s después, no a medianoche.

### Sitio en memoria (issue #157)

De 59,8 a 41,4 MB, y eso contando por primera vez lo que está sonando (9,8). En Chrome, el proceso de la página baja 30 MB al anochecer.

- 2026-12-30: **los sonidos cortos se guardan a 16 bits** (`Pressed`), cada toma con su propia escala, y sin los trozos que ninguna toma usa: de 33,7 a 14,0 MB. En las 212 tomas, la diferencia queda al menos 78 dB por debajo de la propia toma.
- 2026-12-30: **los bucles, en partes de 5 s y no de 8:** de 26,1 a 17,6 MB. No se recodificaron: se volvieron a unir paquete a paquete y se cortaron otra vez. Queda una reserva: con partes de 4 s se ganan otros 4 MB por unos 11 kB más de descarga.
- 2026-12-30: los 0,16 s que cada parte trae de antes no se pueden acortar. Con 0,1, la unión de la música se aparta de lo que daría el archivo entero entre 11 y 18 dB más.
- 2026-12-30: `later` perdió sus 9 s del principio, que no usaba nadie: 46 kB menos de descarga y los mismos sonidos, muestra a muestra en Opus. Se quitan de 0,32 en 0,32 s, que son paquetes enteros en Opus y en AAC. Al primer bloque hay que dejarle su tiempo original (−7 ms): con −6, Chrome lo daba 0,5 ms corrido.
- 2026-12-30: pasar un sonido a 32 bits cuesta, con el procesador seis veces más lento, 2,4 ms en el aviso que más tarda y 5,6 en el cuerno de la noche, el más largo. Descodificar o generar al sonar sí habría hecho esperar a los avisos.
- 2026-12-30: guardar un archivo entero de una vez paraba el juego 20 ms, y 121 con el procesador seis veces más lento. Se hace toma a toma y se deja seguir al juego cada 4 a 12 ms, según lo que tarde el navegador en volver: cada 4 siempre, donde los cuadros son lentos no se acaba nunca. `Math.round` tardaba seis veces más que sumar 0,5 y cortar.
- 2026-12-30: con ese procesador lento, el cuadro más largo al llegar los sonidos de la noche, que es en plena partida, es de 28 a 41 ms (antes, de 22 a 31) y tardan 50 ms más en estar. En el menú, de 54 a 66 ms (antes, de 26 a 100).
- 2026-12-30: **lo que viene, unos 16 MB de los 18,6 libres:** ambientes y llamada, 2,9; un jefe con tres fases (35 s de sonidos), 3,4, y hasta 3 más por lo que suena a la vez; un bucle de más en un cambio de música, 4,4; pueblo, interfaz y entrada, 2,5. Cuenta con **un solo jefe en memoria**: con los tres a la vez faltarían 4. Hoy nada se suelta al acabar su momento; hay que hacerlo con el primer jefe grabado o generado (#161).

### Las copias que esperan a que el navegador las recoja (issue #179)

Cada sonido que suena se pasa a 32 bits en una copia suya, y cada parte de un bucle se descodifica en otra. Cuándo desaparecen lo decide el navegador. Medido en una partida en solitario, con el reloj real y el sonido mudo, que se mezcla igual: 60 s desde 20 s antes del anochecer, disparando sin parar y con 4 a 7 enemigos.

| MB de copias sin recoger | Firefox 162 | Chrome 159 |
|---|---|---|
| Al entrar, los primeros 9 s | 49 y 52 (dos veces) | 45 |
| Al anochecer | 33 y 34 | 23 |
| De noche | 17 a 32 | 10 a 22 |

- 2026-12-31: **no crecen.** En un minuto se hicieron unos 150 MB de copias y, pasada la entrada, en Firefox nunca esperaban más de 34. Con los 16,8 MB de sonidos guardados son unos 51 MB al anochecer, dentro de los 60 del límite, que cuenta lo que suena y no lo que espera.
- 2026-12-31: lo más alto no es la pelea sino la entrada, al descodificar y generar todo a la vez: con lo guardado, unos 65 MB durante unos 9 s en Firefox. El límite de 60 no lo cuenta. El proceso de la página llegó entonces a 248 MB, y de noche se quedó entre 185 y 204.
- 2026-12-31: se contó con un `FinalizationRegistry` sobre cada `AudioBuffer`, que avisa cuando el navegador recoge uno. No se probó una partida larga, ni con cuatro jugadores, ni la versión AAC.

### Los sonidos de un solo jefe a la vez (issue #265)

- 2027-01-01: **lo que fabrica el juego se suelta al dejarlo atrás,** también la Reina y el pueblo. De 7,4 MB que podían juntarse se pasa a 4,2, que es lo que hay mientras la bestia baja del bosque al pueblo.
- 2027-01-01: **los de la Reina se vuelven a hacer en el falso amanecer,** y no antes, para que no coincidan con los del jefe anterior. Tardan 0,2 s en Chrome, y 0,5 s con la página seis veces más lenta (los fabrica otro hilo, que esa prueba no frena). Ella sale a los 3,8 s. Los dos sonidos del falso amanecer van aparte, en `return`, porque suenan antes de que dé tiempo.
- 2027-01-01: **no se sueltan en cuanto dejan de hacer falta.** El jefe puede caer justo antes de que amanezca, y la pantalla va unos 100 ms por detrás de la noticia: su último sonido se habría perdido.
