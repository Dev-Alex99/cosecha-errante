# El código llega por partes

Issue #171. Quedaba 1 kB libre de los 200 y faltaban los jefes, el pueblo y las escenas.

- 2026-12-30: lo que bajaba el navegador al abrir el menú, con brotli y cabeceras:

  | | kB |
  |---|---|
  | Antes | 198,8 |
  | Sin lo que Pixi trae y aquí nadie ejecutaba (WebGPU, lienzo, sus propias hojas) | 187,6 |
  | Además, con cinco partes fuera, tal como cortaba el empaquetador | 175,2 |
  | Lo mismo, con todo el inicio en un solo archivo | 158,3 |

  Las partes sumaban 29,7: sonido 13,1, biomas 10,4, letras 2,4, plantas que despiertan 2,4 y paso 1,4. Quien abría el menú y no jugaba bajaba 188 en total.
- 2026-12-30: con las mejoras del caparazón ya en `main`, el inicio volvió a 161. Bajó a 158 al quitar también de Pixi los vídeos y los nombres de color de CSS. Sacar lo que se construye en el caparazón solo ahorraba 0,5.
- Se decidió que todas llegaran nada más verse el menú, y no al empezar a jugar. Esperar solo ahorraba 14 kB a quien se iba sin jugar, y a cambio una versión publicada con el menú abierto dejaba sin ellas a quien se quedaba: el servidor no guarda los archivos de la anterior.
- Se descargan antes de importarlas. Un `import()` no se puede cortar, no dice que el archivo ya no existe y, en algunos navegadores, recuerda para siempre que falló.
- Con todo el inicio en un archivo, el menú no salía nunca: `main.ts` esperaba a Pixi, y Pixi importaba del archivo que estaba esperando. Por eso `main.ts` va en el suyo.
- 2026-12-30, con la Reina (#101): entera en el inicio, daba 163 de 160. Quedó en 159,5 así:
  - En la parte `boss` (2,2), lo que solo tiene un jefe: sonidos, barra de vida, pasos y adónde mira la cámara al caer.
  - Las siluetas de lo que aún no ha llegado (`outlines.json`) guardan de cada fila cuánto cambia respecto a la anterior: 0,2 menos.
  - Fuera del inicio, lo que solo usa una parte: las piedras y la puerta del paso, y dónde van las señales de lo que despierta. También lo construido en el caparazón, 0,55, que llega con los biomas.
  - Un módulo que usan dos partes acaba en un tercer archivo, que se descarga aparte y no pertenece a ninguna. Lo compartido se queda en el inicio o se repite.
- Lo que rodea a una planta que despierta tuvo un contenedor propio, y sus ondas pasaron por debajo del aro de quien juega: 4 puntos en un cuadro. Solo lo vio `pnpm ver --contra`.

## Lo que solo hace falta jugando (#190)

Con la Reina, el inicio volvía a llenar sus 160 kB, y faltaban las tres etapas, dos jefes y el pueblo.

- 2026-12-31: qué pesaba, midiendo cuánto se ahorra al quitar cada grupo entero: Pixi 69; todo lo que solo usa una partida, 38 (la simulación, 6; cartas, avisos y pistas, 3,5; pausa y volumen, 0,4). Sacar solo fichas y textos no llegaba a 4.
- Todo lo de la partida pasó a la parte `play` (31) y la simulación del modo solo a `solo` (6). El menú espera 127, y quien juega, 158. Topes: 140 y 170.
- No se quitaron de Pixi las máscaras ni los filtros: 2,6 kB a cambio de reemplazar más archivos suyos, que cambian con cada versión.
- **Cuándo se pide `play`.** Con `<link rel="preload">` en la página, el menú no salía antes en una red lenta: competía con sus dibujos, también con prioridad baja. Se pide cuando esos dibujos han llegado, o desde el principio si se vuelve a una partida. En ms, mediana de 5, pulsando 20 ms después de ver el menú:

  | Red | | Menú | Sala abierta |
  |---|---|---|---|
  | 1,6 Mb/s, 150 ms | antes | 1785 | 2046 |
  | | con precarga | 1807 | 2087 |
  | | al llegar los dibujos | 1602 | 2124 |
  | 10 Mb/s, 40 ms | antes | 471 | 602 |
  | | al llegar los dibujos | 428 | 563 |

- **El tirón.** Montar la partida ocupaba 60 ms seguidos con la CPU a un cuarto y 83 a un sexto, justo cuando el menú empezaba a moverse. Casi todo era dibujar las raíces y las hojas de la interfaz. `growLimbs` las da de una en una y no se pierde ningún cuadro. Con un `setTimeout` entre dos, `pnpm ver` no terminaba de cargar: para los temporizadores de la página.
- 2026-12-31, **corregido:** `play` se pedía antes de tiempo y su promesa se guardaba aunque fallara. Como todas las partes usan su archivo grande, un solo 503 al abrir el menú las hacía fallar a todas: 8 peticiones y 4,5 s. Ahora cada archivo se trae una vez para todas y, si falla, se olvida. La prueba no lo vio porque se ponía entre el navegador y la red, y así Chrome no guarda nada y todo se pide dos veces; ahora cuenta lo que le llega al servidor.

## Cuando llegan los biomas (#190)

- 2026-12-31: `addLands` paraba el juego 75-87 ms, y casi todo era preguntar a la tarjeta, uno por uno, si aceptaba los cuatro programas del terreno. `compileApart` los pide a la vez y pregunta con `KHR_parallel_shader_compile`: ninguna tarea larga en cuatro veces, y 10,5 ms lo más que para, contando los cuadros. Lo mide `pnpm medir biomas`, en «llegan», con un navegador sin estrenar: si la tarjeta ya los conoce, no se nota nada.
- Con el contexto perdido, la tarjeta dice que no a todo y eso parecía «no sabe dibujarlo»: pradera para toda la partida. Ahora se espera a que vuelva.
- **Colores con nombre:** `'white'` funcionaría en `pnpm dev` y no en el build. No se hizo nada: el juego no usa ninguno, y las pruebas con navegador abren el build, donde Pixi lanza un error.
- **Lo que se quita de Pixi:** si un archivo que se vacía cambia por dentro, da igual, y si le piden un nombre nuevo, el build falla. El único que se copiaba, `sprite-tiling/init.mjs`, ahora se recorta del original.

## Sitio para cuatro jefes y un pueblo (#204)

Con las tres etapas, las reglas de los dos jefes y el pueblo, «hasta poder jugar» había vuelto de 158 a 169,6 de 170, y el Rescoldo cabía llegando en dos veces.

- 2026-12-31: qué pesaba lo que nadie usa en los primeros segundos, en kB de brotli: la simulación que se colaba en `play` porque el cliente pregunta a las reglas, 5,7; siluetas, 2,3; cartas, votación y lo construido, 2,8; fichas de los dos jefes, 2; lo que se dice y se ve en un paso, 1,1; volúmenes y números del Rescoldo, 0,4. Quedó en 158.
- **Se partió por quién lo usa, y no por tamaño.** El cliente importaba de `systems/` media docena de preguntas (qué se puede plantar, a qué ritmo crece) y con ellas venía todo lo demás. Ahora esas preguntas tienen su archivo, y lo que hacen los enemigos, `minds/`. Se probó antes a quitar `think` al construir, con un plugin: ahorraba lo mismo, y el siguiente que lo usara desde el cliente se encontraba un `undefined`.
- **La ficha de un jefe llega entera,** y no a medias como la del Rescoldo: con media, cada jefe seguía costando cerca de 1 kB en `play`. A cambio hay que decidir cómo se le ve hasta entonces: andando, mudo y con nombre genérico. Son 3-4 kB que viajan con el menú; solo lo ve quien recarga en plena pelea con mala red.
- **Las siluetas** crecían con cada entidad y nadie lo notaba, porque son un JSON. Son lo primero que viaja después de `play`.
- El modo solo espera menos aunque su parte haya pasado de 6,5 a 12,7: antes bajaba lo mismo repartido.
- **Corregido:** al llegar las cartas después que el menú de pausa, Escape abría la pausa en lugar de cerrarlas. Las teclas las oía primero quien antes se había apuntado. Lo vio `scripts/live/menus.ts`.
- El tipo de una parte entera (`Code['pass']`) no se puede usar en `game.ts`: arrastra `import.meta` a los `tsconfig` de las herramientas.

## Cada parte, cuando la bestia se acerca (#204)

La descarga inicial llegó a 439,94 de 440 con el mapa, y faltaban un jefe y las fases de otro.

- 2026-12-31: **ya no llegan todas con el menú.** Bajó a 407, con el tope en 420. Se pide lo del paso, el jefe y el pueblo desde la mitad de cada etapa, y lo de cualquier día y noche al entrar en una partida (`coming.ts`). Con el menú solo quedan jugar, el sonido y los biomas.
- **Una versión publicada a media partida** era el motivo para traerlo todo con el menú. En una sala no importa: vive en la memoria del servidor que tiene sus archivos, y acaba con él. Quien juega solo se guarda los archivos en la caché del navegador al empezar (`reserve.ts`), también dibujos, que antes tampoco tenía hasta llegar a cada bioma.
- **Descartado:** que el servidor guarde los archivos de la versión anterior. Pide un disco que sobreviva al cambio de contenedor, y solo servía a quien juega solo.
- **Quien dejaba el menú abierto mientras se publicaba** se habría quedado sin cartas. Al pulsar jugar se pregunta al servidor por el archivo de entrada y, si ya no está, la página se recarga sola y sigue con lo pedido. Una vez, por si la versión nueva tampoco está entera.
- **Un `Image` ya decodificado se decodifica otra vez** al subirlo a la tarjeta gráfica, con el juego parado: 11,7 ms la hoja mayor. Con `createImageBitmap`, 7,9.
- **Medir un tirón con el reloj real** engaña: la misma parte dio 13,9 ms y luego 4,0. Lo que pone el juego está todas las veces, y lo demás es del navegador; por eso `pnpm medir biomas` da el menor de tres y, al lado, lo que hay sin que llegue nada.

## Lo que queda libre tras los tres jefes (#161)

2026-12-31, con las dos Reinas, el Rescoldo, el Hambre Blanca y el pueblo guardado. Los topes no se movieron, salvo `part:solo`, de 16 a 18.

| | kB | Qué ocupa |
|---|---|---|
| Descarga inicial | 417 de 420 | Lo que llega con el menú y al entrar en una partida |
| Siluetas (`outlines`) | 3,9 de 4 | `outlines.json`, 2,75, y pintarlas, 0,9. De las 29, doce son de jefes y suman 1,6; la mayor es la de `blizzard`, 0,20, y la de un enemigo corriente, 0,05 |
| Jefes (`boss`) | 3,9 de 4 | Lo común a todos (`render/boss.ts`), 1,4; los sonidos de la Reina, 1,1; su ficha, 0,7; soltar los dibujos de los que se quedan atrás, 0,26 |
| Hambre Blanca (`hunger`) | 4,0 de 4 | Sus sonidos, 1,65; su ficha, 1,1; la de lo que lanza, 0,75 |
| Arte más grande | 98,6 de 100 | `blizzard`. La siguen `hunger`, 96,4, y `ember`, 93,5 |

Lo de cada archivo es lo que se ahorra al quitarlo, sin las cabeceras, que `pnpm medir` sí cuenta. Por eso no suma lo mismo.

**Qué haría quien añada el siguiente.** Nada de esto está probado:

- **Otro jefe no cabe en `boss`.** Trae su propia parte, con ficha y sonidos, como `ember`. Si aun así hace falta sitio, lo que solo es de la Reina (1,8) puede irse a otra, como se hizo con `fury`.
- **Las siluetas de los jefes, aparte.** Viajan al empezar y solo hacen falta cerca del paso: con un archivo suyo que `coming.ts` pida allí quedarían 1,6 libres. Hay que mirar qué ve quien recarga en plena pelea, que hoy las tiene antes que nada.
- **Un dibujo grande se parte por fases,** cada una en su `pack`, y no se le sube el tope: el Hambre Blanca va en tres y la última Reina en cinco. Antes de partir, repetir medio cuerpo entre fotogramas (`legs` y `body`), que fue lo que más bajó en la Reina.
- **A la descarga inicial no se le añade nada** que no se vea en los primeros segundos: lo que falta se pide al acercarse.
- **Empaquetar todos los dibujos** llegó a tardar 14,4 s con la máquina tranquila, y la prueba que lo repite (`arte.test.ts`) espera 20. Con la máquina ocupada `pnpm romper` se negó dos veces a empezar por esa prueba. Ahora tarda 6,6: [en qué se iba](../environment/quality-gate.md#empaquetar-los-dibujos-en-la-mitad).

## El voto de tierra no cabía en `playable` (#102)

2026-12-31. «Código hasta poder jugar» llegó a 170,0 de 170 kB en la CI. El tope no se movió; lo que se movió es lo que llegaba antes de tiempo:

- **Las dos Reinas viajaban a medias con `play`:** el nido que ponen (`queen-brood.ts`) pedía dos colores a `queen.ts`, y con ellos venía todo lo que se dice, se oye y salta de ellas. El build no lo ve, porque ninguna parte nombra ese archivo. Ahora la ficha de ese nido y las de las dos llegan con la parte `queen`, y mientras tanto el nido se ve como cualquier otro.
- **Los estilos de las cartas** (`cards.css`) los esperaba el menú. Llegan con ellas, en la parte `cards`, como los del mapa con `map`.
- **Lo que se dice del voto** está en `choices`: sin las cartas no hay nada que elegir, y la esquina calla.

Son 2,0 kB menos antes de jugar. Lo siguiente que se podría sacar, sin probar: lo que se dice de un viaje perdido (`lostText`) y los avisos del pueblo guardado (`our-village.ts`), unas décimas cada uno.

## La fuente, de 16 a 3 kB (#255)

2026-12-31. #248 y #249 cabían por separado y juntos dejaron `playable` en 170 de 170, con `main` en rojo. Nadie había mirado la fuente, que era la décima parte de lo que se espera hasta poder jugar.

| Qué se le deja | kB |
|---|---|
| Entera | 16,0 |
| Solo lo que se escribe en español | 10,5 |
| Además, sin las variantes de cifras, que nadie pide | 9,7 |
| Además, sin las instrucciones de ajuste a la rejilla | 3,0 |

- **Las instrucciones de ajuste** (hinting) colocan cada letra en los puntos de la pantalla, y solo las sigue quien pide el ajuste completo. Comparado en Chrome sobre Linux, a siete tamaños de 14 a 40 px: sin ajuste, como en macOS, y con el ligero, que es lo habitual en Linux, las letras son idénticas punto por punto. Con el completo se leen igual, pero cada letra ocupa puntos enteros y el texto se ensancha, un 9 % a 16 px. **Sin comprobar en Windows.** La opción `--font-render-hinting` de Chrome no hizo nada: hay que cambiar el ajuste con `FONTCONFIG_FILE`.
- **Lo que pueda llevar el nombre de un jugador** (`ç`, `ö`, `ã`) está en otro archivo, `jersey-latin.woff2`, de 4,8 kB, que el navegador solo pide si alguien lo escribe. Fuera del latín, como antes: la fuente del sistema.
- `scripts/font.test.ts` falla si un texto del juego usa una letra que no está.
- **La licencia (OFL) va con cada copia:** el build sirve `OFL.txt`, y Créditos la nombra y la enlaza.
- El tope de «código hasta poder jugar» bajó de 170 a 162, para que lo ganado no se gaste sin que nadie lo note.

## Lo que Pixi se apunta solo (#282)

2026-12-31. 159 de 162 kB, y por entrar la escena del menú, la guía, la Reina nueva y dos cultivos. Ningún archivo propio pasa de 3 kB; Pixi eran 77.

| Qué dejó de llegar antes de jugar | kB |
|---|---|
| De Pixi: máscaras, filtros, fotos de la pantalla, sombreadores para WebGPU, el reloj y el tamaño de `Application` | 8,0 |
| Lo que hacen los disparos al caer y el chile, que solo ejecuta quien simula | 0,9 |

- **Por qué el empaquetador no lo quitaba:** Pixi apunta cada pieza en sus listas al cargarse. Se quitan de esas listas en `scripts/build/pixi.ts`, que detiene el build si Pixi cambia esos archivos. En #190 se descartó por 2,6 kB. Con lo demás de la tabla ya sale a cuenta.
- **Lo que Pixi ya no lleva lo rechaza el lint** (`.oxlintrc.json`): máscaras, filtros, `Graphics` y `RenderContainer`. Todo funciona con `pnpm dev`. En el build, una máscara da un error, importar `Graphics` deja el juego sin arrancar (`Cannot read properties of null (reading 'contextChange')`) y `RenderContainer` no pinta nada, sin avisar. Si algún día hace falta uno, antes hay que devolver su pieza en `scripts/build/pixi.ts`.
- `RenderGroupSystem` arranca la pieza de las máscaras de color sin preguntar si está: sin quitar también esa línea, el juego no pinta nada y el build sale bien. Solo se ve abriendo el juego.
- **La ficha de la cebolla se queda en `play`:** pesa unas décimas, casi lo mismo que su sustituto.
- **Lo que queda de Pixi** (69 kB) lo usa el juego. El siguiente trozo suelto es su reloj (0,7), que aún marca cuándo soltar texturas.

## El cargador de Vite, fuera (#362)

2027-01-01. Vite envuelve cada `import()` en un cargador suyo que pide antes los archivos de la parte: 1,1 kB antes de poder jugar. `code.ts` ya los trae todos, los reintenta y sabe cuándo el servidor no los tiene, así que `scripts/build/parts.ts` lo cambia por una función que solo llama.

- **`modulePreload: false` no vale:** quita también de la página el aviso que pide `game` y `play` pronto, y quien entra esperaría un viaje de red más. Por eso se filtra con `resolveDependencies`.
- **El cargador traía también los estilos** de una parte que los tuviera en un archivo. Ninguna los tiene (van con `?inline`), y el build se para si una los trae.

## Lo que el juego no puede pedirle a Pixi (#363)

2027-01-01. Otros 6 kB menos antes de jugar, sin mover nada a una parte. Salen los métodos de funciones que el juego no tiene; la lista, con el motivo de cada grupo, es `scripts/build/unreachable.ts`.

- **Que algo no se ejecute no quiere decir que sobre.** Se buscó con la cobertura del navegador, jugando 24 s con el build: 92 kB sin comprimir de Pixi no se usaron. De ahí, diez escenarios comparados daban `IGUAL` con un recorte que habría fallado al primer atardecer (`setSize`, en `render/twilight.ts`) y con cualquier `tint` dado como texto (`toBgrNumber`). Se vio leyendo quién llama a cada método, no jugando.
- **Se queda lo que depende del equipo,** aunque aquí no se vea: WebGL 1, la pérdida del contexto, los formatos de textura y el error de un sombreador que la tarjeta rechaza.
- **No se borran, se vacían:** otra clase puede tener un método con el mismo nombre, que se llamaría en su lugar, y una propiedad que no está se escribe sin que nadie lo note. Vacíos, dicen su nombre.
- **El lint no lo ve todo:** `width` de un `Container` corriente o `new Container({ mask })` lo pasan, porque otros objetos sí tienen esos nombres. Por eso `pnpm dev` vacía los mismos métodos, y el error sale al probarlo y no en el build.
- **Con otra versión de Pixi el build se para** hasta que alguien mire si algo nuevo llama a lo que falta.
- **De reserva,** medido con builds: textos y estilos de Controles y Créditos en `pages`, 0,5 kB; nombres iguales en las listas de `export`, 0,5; las letras talladas que el menú no escribe, 0,4. Sin medir: juntar los dos archivos de `play`, unos 0,4, y lo que se dice del pueblo guardado (`our-village.ts`), unos 0,7.
