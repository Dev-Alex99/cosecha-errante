# La puerta de calidad y sus agujeros

- 2026-12-26: la primera versión de `pnpm verify` (PR #6) pasó su propia CI y sus pruebas. Un revisor independiente, con el encargo de colar infracciones en vez de leer el código, encontró tres huecos: `globalThis.Math.random()`, referencias de triple barra y pruebas de cliente sin comprobar tipos. Se cerraron en `6a74f55`.
- Aprendizaje: las herramientas de las que depende todo se revisan atacándolas.
- 2026-12-26: typescript-eslint 8.77 no cargaba con TypeScript 7.1; por eso se eligió oxlint.
- 2026-12-26: el revisor del PR #12 tumbó el servidor con un cliente que nunca lee las respuestas, un caso que ni la auditoría ni el constructor habían visto. Confirma la regla: red, simulación y herramientas pasan por un revisor que ataca.
- 2026-12-26: el revisor del PR #23 borró tres reglas del juego y `pnpm repetir` siguió diciendo «IGUAL»: detectaba 46 de 71 cambios pequeños porque las partidas grabadas nunca llegaban a ciertas situaciones. El mismo día, 13 de 26 cambios de números no movían la tabla de `pnpm equilibrio` (issue #27).
- Aprendizaje: una herramienta que da permiso se prueba rompiendo a propósito lo que vigila y contando cuántas roturas ve. Que sus propias pruebas pasen no dice nada.
- 2026-12-26: `pnpm romper` (issue #28), ejecutado sobre lo que vieron los revisores: en el PR #25 señala las tres reglas sin prueba que su revisor encontró a mano; en el #23, solo una, porque el resto estaba en código que ese PR no añadía o en `scripts/`. No encuentra una regla que falta, ni un ataque.
- Su primera versión contaba como «detectada» cualquier prueba que Vitest marcara como fallida, también las que no llegó a ejecutar tras el primer fallo, y nombraba a la culpable equivocada. Se vio al repetir a mano varias de sus respuestas, no en sus pruebas.
- 2026-12-26: `perMessageDeflate`, `setNoDelay` y otros ajustes sobreviven siempre a `romper`: no cambian lo que pasa, solo cuánto cuesta. Un superviviente es una pregunta, no un fallo.
- 2026-12-26: Chrome avisa de que cierra la conexión de una página al congelarla, pero el servidor la ve abierta hasta que despierta. Firefox da a una página oculta un fotograma tras 1, 2, 4, 8… s; Chrome, ninguno.
- 2026-12-26: `pnpm equilibrio --contra` compara unas 1300 cifras. Con las mismas reglas y otras semillas, un margen del 95% daba 45 «cambios» por informe; el margen que usa, uno en 30 informes (issue #27).
- 2026-12-26 (PR #35): al añadir un enemigo de prueba, cuatro pruebas ajenas se ponían en rojo porque fijaban el resultado exacto de partidas enteras. Una prueba así no distingue un fallo de un cambio de contenido (`77c94bf`).
- 2026-12-26 (PR #51): dos fallos de CI sin culpa del código. `medir:ci` agotaba el tiempo porque la página pedía cuadros más deprisa de lo que el procesador los pintaba. La cola reventaba siempre en el mismo sitio, el primer reinicio tras medir 7,5 s: la página ya había acabado y seguía bloqueada. Y dos `pnpm ver` iguales daban un `estado.json` distinto porque se escribía después de cerrar el navegador: `ausente` dependía de si el servidor ya se había enterado.
- La segunda causa se buscó primero donde no era. El fallo decía «las capturas» y solo se miraron las imágenes; de paso apareció que Chrome podía pintar de dos maneras los bordes de la interfaz (3 de 16 veces dibujando por software; ninguna de 32 con `--disable-partial-raster`). El arreglo se dio por bueno con seis ejecuciones de CI en verde, y la séptima falló.
- Aprendizaje: si algo falla una vez de cada diez, unas cuantas ejecuciones en verde no prueban nada. Prueba retrasar a propósito lo que se sospecha: si el fallo sale igual, esa es la causa. Y una comparación que falla debe decir qué parte cambió.
- Lo que sí lo prueba: repetir `verify` en diez máquinas de CI a la vez, tres veces cada una, con el código de antes y con el nuevo. Con el de antes fallaron 7 de 30; con el nuevo, ninguna.
- Aprendizaje: sin tarjeta gráfica, casi todo el tiempo de CI era pintar lo que nadie mira, y componer la interfaz costaba más que dibujar el juego. Antes de abaratar una prueba, conviene medir qué proceso gasta el procesador.
- 2026-12-26 (PR #51): crear un `{ x, y }` en cada disparo hacía que el motor recompilara sin parar lo que lee `PLOTS`, y una partida entera tardaba el doble. Ninguna prueba lo notó; se vio en el tiempo de `absent.test.ts`. `node --trace-deopt` dice qué función se recompila.
- 2026-12-26 (issue #53): quitar tres sucesos que nadie leía daba `DISTINTO` en `pnpm repetir`. Se quitan también de la otra versión antes de comparar (`scripts/repetir/former.ts`), y el resto dio `IGUAL` en 392.470 ticks. Para la imagen, las dos versiones jugaron a la vez los mismos escenarios y se comparó cada cuadro entero, no unas capturas: es un script de usar y tirar, no está en el repositorio.
- 2026-12-26 (issue #55): el tiempo de procesador comparado con un trabajo fijo sí se puede vigilar en una máquina ocupada. Repetido 18 veces por versión, en núcleos rápidos y lentos y con otros programas ocupando los mismos núcleos, un tick costó de 8,0 a 9,6; con el error de `5f77c86`, de 13,2 a 18,6. Más clara aún es otra cuenta que casi no varía: cuántas veces se recompila una misma función, de 7 a 10 frente a de 50 a 73.
- La primera versión de esa medida pasó sus pruebas y no vio el caso real. Jugaba las dos estrategias en el mismo proceso, y así V8 conoce todas las formas desde el principio y nada se recompila. Se descubrió volviendo a meter el error, no leyendo el código.
- 2026-12-26 (issue #55): el hook de `git push` se probó repitiendo las 64 subidas de las 19 ramas que había: rechaza una, el `wip: all` del PR #49. El otro caso real no llegó a subirse, y también lo rechaza: una rama puesta sobre un `main` más nuevo sin sus archivos, que devolvía 11 a como estaban.
- 2026-12-26 (issue #55): en el código del PR #56, 24 de 295 roturas de `pnpm romper` solo las nota `arte.test.ts`. Antes salían como no probadas.

## Puntos ciegos conocidos

A 26 dic 2026, según los PR #31 a #52:

- **`pnpm repetir`:** `IGUAL` no dice nada de lo que ninguna partida usa, como las mejoras del PR #33. Y quitar un suceso que ya nadie lee deja de dar `IGUAL` aunque nadie lo note al jugar (issue #53).
- **`pnpm romper`:** no cambia números, no ejecuta lo que necesita WebGL (`render/`, `art/`) ni las pruebas de `scripts/`. Si el tope de tiempo no alcanza, deja roturas sin probar y lo dice al final: 90 de 173 en el PR #49.
  - Desde el issue #55 ejecuta también `arte.test.ts` y `room-recording.test.ts`. Las que abren el navegador, solo con `--navegador`.
- **`pnpm equilibrio`:** no puede decir si una decisión se entiende. Una revisión con otras semillas sacó a la luz una regla fija que el PR daba por empate (solo maíz con 2 jugadores).
- **`pnpm luz`:** `verify` solo ejecuta una parte (avisos, hormigueo y noche con cuatro juntos). Un dibujo nuevo poco legible pasa la puerta.
- **`pnpm sonidos medir`:** dice si un sonido satura o tapa un aviso, no si gusta.
- **`sound.test.ts`:** no nota que falte el compresor del limitador, porque la curva que va detrás sujeta el techo ella sola (visto en el PR #51, también en `main`).
- **CI dibuja por software:** los límites de tiempo real necesitan otro valor allí. El PR #48 falló al medir un 8% de CPU donde en local salía menos del 2%.

Relacionado: [bases técnicas](../decisions/technical-foundations.md), [lo que nunca se probó](never-tested.md).
