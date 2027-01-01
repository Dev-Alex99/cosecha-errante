# Lo que espera una fusión en la CI

- 2027-01-01 (issue #328): en los 49 trabajos `live` de ese día, de 248 a 513 s, con una mediana de 354. Cuarenta pasaban de 5 minutos. En 17 de 26 ejecuciones era el último en acabar.
- **No era espera, era CPU.** Los cuatro núcleos iban al 96-97% de principio a fin, unos 1400 s de núcleo, y el 78% lo gastaban las páginas. Instalar son 1-3 s y el build, 2. Por eso da igual cuántas pruebas vayan a la vez: con 5, 8 o 12 tardaba lo mismo, y con 12 alguna pasaba de sus 60 s.
- **Varía por el procesador que toque.** El mismo código tardó 311 s en un EPYC 9V74 y 375 en un 7763. Además, la primera vez que una máquina recién encendida abre Chrome puede tardar de 1 a 23 s: lo lee del disco. Ahora se lee mientras se instala lo demás.
- **Un quinto se iba en sonidos que nadie oye.** Cada página generaba todos los suyos. Sin eso, en la misma máquina, de 278 a 225 s. Solo los generan las pruebas que los escuchan.
- **Lo que pasa antes de jugar** (menú, sala, entrada, páginas) era el 39% del trabajo. Va en `live-menu`, en la máquina de las medidas, que acababa en 65 s: así no hace falta una máquina más.
- **Lo que no sirvió:** pintar menos cuadros por segundo (a 30 y a 20 tarda igual) y quitarle compiladores a V8 (igual o, sin los dos, el doble).

- **Después,** en tres ejecuciones, `live` tardó 207, 249 y 200 s, y la máquina de las medidas, 159, 189 y 216. Ahora la última suele ser `paint`, con 281-292.

## Fallos que solo salían con la máquina ocupada

- **`TargetCloseError` con todas las pruebas pasadas:** un `page.evaluate` sin `await` que la página dejaba a medias al cerrarse. Repetido aparte, 25 de 25. Lo que una prueba deja en marcha va con `live.meanwhile`: se espera antes de cerrar, y si falla de verdad, falla la prueba.
- **Un botón del mando que contaba dos veces:** pulsar y soltar eran dos llamadas, y a los 0,4 s el juego lo toma por mantenido.
- **La escena de entrada que ya no se contaba:** si los dibujos del menú tardan más de 2 s, el juego se la salta, y es lo que debe hacer. Una prueba que la necesite usa `takesItsTime` (`scripts/ver/scene.ts`).
