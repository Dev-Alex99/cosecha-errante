# Lo que espera una fusión en la CI

- 2027-01-01 (issue #328): en los 49 trabajos `live` de ese día, de 248 a 513 s, con una mediana de 354. Cuarenta pasaban de 5 minutos. En 17 de 26 ejecuciones era el último en acabar.
- **No era espera, era CPU.** Los cuatro núcleos iban al 96-97% de principio a fin, unos 1400 s de núcleo, y el 78% lo gastaban las páginas. Instalar son 1-3 s y el build, 2. Por eso da igual cuántas pruebas vayan a la vez: con 5, 8 o 12 tardaba lo mismo, y con 12 alguna pasaba de sus 60 s.
- **Varía por el procesador que toque.** El mismo código tardó 311 s en un EPYC 9V74 y 375 en un 7763. Además, la primera vez que una máquina recién encendida abre Chrome puede tardar de 1 a 23 s: lo lee del disco. Ahora se lee mientras se instala lo demás.
- **Un quinto se iba en sonidos que nadie oye.** Cada página generaba todos los suyos. Sin eso, en la misma máquina, de 278 a 225 s. Solo los generan las pruebas que los escuchan.
- **Lo que pasa antes de jugar** (menú, sala, entrada, páginas) era el 39% del trabajo. Va en `live-menu`, en la máquina de las medidas, que acababa en 65 s: así no hace falta una máquina más.
- **Lo que no sirvió:** pintar menos cuadros por segundo (a 30 y a 20 tarda igual) y quitarle compiladores a V8 (igual o, sin los dos, el doble).

- **Después,** en tres ejecuciones, `live` tardó 207, 249 y 200 s, y la máquina de las medidas, 159, 189 y 216. Ahora la última suele ser `paint`, con 281-292.

## La máquina que solo pinta

- 2027-01-01 (issue #352): en once ejecuciones de `main`, `paint` tardó de 180 a 334 s, con una mediana de 256, y solía ser la última. `luz` y `late-drawings` acababan a la vez porque se quitaban los núcleos una a la otra.
- **`late-drawings` es unas cuatro quintas partes de ese trabajo:** una página por cada uno de los ~117 escenarios. Lo que cuesta cada una está muy repartido: abrir, jugar 4 s, traer las 22 partes de una en una y pintar el bioma.
- **Lo único que sobraba eran los nodos de los sonidos.** Ya no se calculaba la onda, pero se creaban todos. En lo que hace una página, aquí, de 1406 a 1216 ms; hasta el menú, de 386 a 242. `live` también lo aprovecha.
- **`luz` va en la máquina de `pages`, detrás de lo demás,** que acababa en 78-116 s. Al lado no: `medir` se queda sin tiempo.
- **Lo que no sirvió:** quitar las ondas también en `pnpm ver --contra`. Abrir una página baja de 1,6 a 0,7 s, pero con cuatro núcleos y sin tarjeta gráfica tres escenarios tardaron 142 s en vez de 144: casi todo es pintar.

## La prueba de `contra` que rozaba sus 60 s

- 2027-01-01 (PR #339): «shows the first frame that changes both times» tardaba del 58 al 100% de su límite, y una vez se pasó. **No era lo que comprueba:** la que falla enseguida gastaba casi lo mismo. Las cuatro abrían ocho páginas a la vez, y cada una esperaba a las demás: de 9 s, 7 eran abrir.
- Aquí, con cuatro núcleos y sin tarjeta gráfica: sin generar las ondas de los sonidos, de 11,9 a 8,2 s; en dos tandas, primero las que comparan imágenes, 5,6. El archivo entero, de 14,2 a 10,5.
- **Lo que no sirvió:** que las que solo miran un mensaje no trajeran los dibujos. Ahorraba 0,2 s.

## Las pruebas que solo calculan

- 2027-01-01 (issue #342): `situations.test.ts` agotó sus 60 s en `main` sin que el juego fallara. En 24 ejecuciones de ese día tardó de 27 a 59 s. En la CI nunca hay notas de una vez anterior, y sin ellas jugaba 60 de las 76 partidas, cada una dos veces: al grabarla y al mirarla.
- Ahora se mira mientras se graba, y los estilos se reparten el tiempo y no el número de partidas. Sin notas, de 19,5 a 7,1 s en un núcleo de aquí; en una máquina lenta de la CI, 18,5. Las partidas de `chaos` cuestan unas cuatro veces menos que las de `team` y traen casi todo lo raro: antes cada una esperaba a una larga.
- **No se guardan las notas entre ejecuciones:** solo bajaría de 6,8 a 3,5 s. Tampoco se ordena la lista a mano: ya caducó dos veces.
- **Las órdenes de `equilibrio` van de una en una en la CI.** Cada proceso que juega gasta 2,7 s de núcleo en 1 s de reloj, casi todo V8 compilando en segundo plano. Con cuatro núcleos, ocho a la vez acababan igual de tarde que de una en una (28 s), pero la peor prueba pasaba de 3,1 a 8,7 s. Quitarle compiladores a V8 duplica el tiempo.
- **Lo que no sirvió:** hacer a la vez las pruebas de los paquetes y las de las herramientas, que van una detrás de otra con dos núcleos libres. La máquina acababa en 195 s en vez de 225, pero todo iba más lento: `situations` subió de 18,5 a 48 s, otra vez al 80% de su límite.

## Fallos que solo salían con la máquina ocupada

- **`TargetCloseError` con todas las pruebas pasadas:** un `page.evaluate` sin `await` que la página dejaba a medias al cerrarse. Repetido aparte, 25 de 25. Lo que una prueba deja en marcha va con `live.meanwhile`: se espera antes de cerrar, y si falla de verdad, falla la prueba.
- **Un botón del mando que contaba dos veces:** pulsar y soltar eran dos llamadas, y a los 0,4 s el juego lo toma por mantenido.
- **La escena de entrada que ya no se contaba:** si los dibujos del menú tardan más de 2 s, el juego se la salta, y es lo que debe hacer. Una prueba que la necesite usa `takesItsTime` (`scripts/ver/scene.ts`).
