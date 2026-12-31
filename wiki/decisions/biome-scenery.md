# El paisaje de los biomas (issue #134)

Cómo se hace uno está en [la guía de arte](../../docs/ARTE.md#biomas). Aquí, qué costó llevar la [prueba visual](biomes-and-last-night.md#prueba-visual-rama-proto128-biomes-9055de7) a `main`. Tarjeta gráfica: Intel ARL.

- 2026-12-30, **estilo aprobado:** el propietario vio la prueba y dijo «los biomas perfectos». Se reconstruyó igual; lo que cambia está en la tabla.
- 2026-12-30, **suelo y caparazón los pinta un worker,** y cada imagen va a la tarjeta gráfica en un cuadro distinto. En la prueba, pintar paraba el juego de 320 a 620 ms.
- 2026-12-30, **10 llamadas de dibujo de 12,** también durante el paso, porque los dos biomas se dibujan en la misma llamada. Una textura con otro `alphaMode` parte el lote: patas y cola costaban 3 más.
- 2026-12-30, **basura:** `Math.hypot` deja un objeto por llamada. Quitarlo de los copos y de `Actors.nearest` bajó el hielo de 5,0 a 4,5 MB/s.

| Qué se apartó de la prueba | Por qué |
|---|---|
| Línea de tinta alrededor del jugador, del aro y de la flecha en la nieve, de día | El borde se distinguía del suelo ΔE 14-16; ahora, 33-38 |
| En el hielo anochece en 2,4 s y no en 3 | 1 s después de empezar había 7 enemigos difíciles de ver con deuteranopía, y el tope es 1 |
| La luz de las luciérnagas avanza de 4 en 4 unidades | El grano de la noche hervía a su alrededor |

- **El hormigueo se mide sin lo que vuela.** Un copo que pasa por encima de un punto también cambia y vuelve, y no es un parpadeo del suelo. La luz que da sí se mide.
- **El cuadro más largo se mide dos veces y vale el menor:** con la bestia quieta también salía alguno de 21 ms, porque el escritorio usa la misma tarjeta.

## El ambiente

- 2026-12-30: cada bioma tiene el suyo (hojas; brasas; viento), generado por el juego en 14 s sin costura. Descodificado, cada uno son 1,3 MB, y en el paso suenan dos. Al principio no cupo: `main` ocupaba 59,8 de los 60 MB. Entró cuando hubo [sitio](art-and-sound-systems.md#sitio-en-memoria-issue-157), y con la llamada de la bestia (`onward`) quedan en 45,9.
- 2026-12-30: el bosque lo oye todo el mundo, porque hoy las partidas solo van por él. De día sube el conjunto 0,6 LUFS.
- 2026-12-30: ninguno tapa los avisos. Con cada ambiente y la música de noche, los cinco avisos que se midieron pierden como mucho 0,2 dB sobre todo lo demás.

## Con el paso y con los demás

- **La frontera se da la prisa justa para no estar cuando la bestia se para en el paso.** Si amanece a menos de unos 45 s de llegar, corre más que el terreno.
- **En el paso no cambia el bioma.** Ya no camina, y la frontera habría cruzado las rocas despacio y con la bestia quieta.
- **El cielo rojo de la última noche es de cada bioma.** Con el de la pradera, en el hielo quedaban 4 enemigos difíciles de ver con protanopía (tope, 3) y en el volcán, con cuatro jugadores, el 33% del suelo como de día (tope, 30).

Relacionado: [cada día, un bioma](a-biome-a-day.md), [sistemas de arte y sonido](art-and-sound-systems.md).
