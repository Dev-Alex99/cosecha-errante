# Contenido por piezas (capa 2)

Cómo se añade algo está en `AGENTS.md`. Aquí está por qué quedó así.

- 2026-12-26: la capa 2 (issue #14) nació de un experimento de la auditoría: un cultivo añadido solo como datos pasó tipos y pruebas y rompió la partida. La meta fue que olvidar una parte no compile.
- 2026-12-26 (`3629af2`, PR #31): cada cultivo, enemigo y disparo pasó a su archivo, con id explícito. El revisor añadió dos enemigos de usar y tirar: un topo que se entierra tocó 18 archivos y un jefe, 10; el compilador apenas pidió dos de los once compartidos que no estaban en la guía. De ahí salió el issue #32, que no estaba en el plan.
- 2026-12-26 (`9a29f15`, PR #35): con estados declarados por cada enemigo, los mismos dos costaron 5 archivos cada uno. Se eligió no hacer una máquina de estados: `think` siguió siendo una función y el estado sustituyó a los contadores `windup` y `charge`.
- Aprendizaje: una estructura «fácil de ampliar» se mide ampliándola con algo que tenga mecánica propia y contando archivos. El contenido parecido al que ya hay no enseña los huecos.
- 2026-12-26 (`b779e3c`): la frecuencia de cada parásito pasó de umbrales a pesos por noche. Con umbrales, uno nuevo con el mismo valor que la avispa la hacía desaparecer sin que ninguna prueba ni Git avisaran.
- 2026-12-26 (`3629af2`): al entrar se compara una huella de todos los ids, no solo un número de versión. Dos ramas que suben el mismo número se fusionan sin conflicto. Volvió a pasar con el formato: los PR #33 y #35 lo habían subido los dos a 3. Desde `9a29f15` una prueba une ese número, en la misma línea, con el hash de una muestra de lo que viaja.
- 2026-12-26 (`55e1495`, PR #33): por la red viajan ids de mejoras, no números, y servidor y cliente calculan las estadísticas con la misma función. Con una mejora que solo conociera el servidor, a 150 ms el 33% de los snapshots corregía el disparo siguiente. Quedó una sola mejora, de prueba: qué se ofrece y cuándo se dejó para la capa 5.
- 2026-12-26 (`1d5e9ad`, PR #43): las fichas del cliente obligan a escribir también lo que no hay (`null`, `'silent'`, `'missing'`). Así las tablas de lo que falta salen del código y no de una lista aparte.
- 2026-12-26 (`47fe18f`): el mínimo de mundo visible quedó en 560x300. El issue y el mensaje de `1c2c1e6` dicen 640x360, que se descartó: en una ventana de navegador a 1080p bajaba de 3 a 2 píxeles por unidad y todo se veía más pequeño.

Relacionado: [bases técnicas](technical-foundations.md), [sistemas de arte y sonido](art-and-sound-systems.md), [la puerta de calidad](../environment/quality-gate.md).
