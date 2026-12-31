# Lo que se construye al amanecer (issue #111)

Cómo es hoy está en [el diseño](../../docs/DISENO.md#lo-que-se-construye-una-elección-de-todos-al-amanecer). Aquí, qué se midió y por qué quedó así. Todo es del 30 dic 2026. El propietario pidió, tras jugar, un almacén que pudiera crecer; la normal le pareció correcta, casi fácil, y estas mejoras no debían bajarla.

- **Un solo sitio calcula el almacén:** `computeShell` (`shell.ts`), con el tope de 16. Lo que añada el pueblo (#164) entra ahí.
- **El huerto extra es un bancal de tres,** no de dos como decía el issue: así es igual que los que trae cada persona, se planta, se riega y se abre como ellos, y el pozo tiene sentido en él.
- **Las noches crecen más deprisa** (`NIGHT.base` 8 → 6, `perDay` 11 → 13). La primera se queda igual, en 19, porque aún no hay nada construido; las siguientes pasan de 30, 41 y 52 a 32, 45 y 58. Con las mejoras y las noches de antes, `medio` con 4 en la alta pasaba de ganar el 13% al 42, y en solitario en la normal, del 68 al 72. En la normal, solo (600 partidas por fila):

| `base` / `perDay` | `medio` | `aLoMismo` |
|---|---|---|
| sin mejoras, 8 / 11 | 68 | 81 |
| 8 / 11 | 72 | 91 |
| 7 / 12 | 71 | 89 |
| **6 / 13** | **69** | **86** |

- **Ninguna mejora elegida siempre gana a `adaptativa`** en la alta (% de victorias en 200 partidas, con las semillas 0 y 1; el margen es de 3 a 5 puntos):

| Elige siempre | 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| `adaptativa` (varía) | 98 y 94 | 88 y 91 | 90 y 94 | 95 y 93 |
| Huerto extra | 96 y 97 | 88 y 92 | 91 y 95 | 94 y 93 |
| Granero más hondo | 99 y 96 | 92 y 92 | 90 y 93 | 89 y 90 |
| Faroles vivos | 95 y 95 | 89 y 92 | 92 y 94 | 92 y 89 |
| Raíces fuertes | 97 y 97 | 92 y 92 | 91 y 96 | 95 y 90 |
| Abono | 95 y 95 | 86 y 90 | 89 y 96 | 92 y 93 |
| Pozo | 95 y 93 | 91 y 88 | 91 y 90 | 92 y 93 |

- **Más almacén hundía a un bot, y no era la regla.** `siempreGranero` ganaba el 70% con 4, frente al 92 de `adaptativa`. El bot planta en proporción a lo que cabe: con 16 huecos plantaba un 60% más, casi todo maíz, y dejaba las calabazas. Al enseñarle que en más sitio se guarda más, pero no se gasta antes, sube a lo que se ve en la tabla.
- **El pozo no se usa si se riega cada planta al ponerla.** Los bots plantan ahora el bancal entero y luego riegan. Aun así es, con Raíces fuertes, la que menos mueve: da algo más de tiempo libre de día y más maíz para la bestia. Raíces fuertes solo cuenta para quien deja que muerdan el corazón, y un equipo de `adaptativa` apenas lo deja.
- **Qué cambia al quitar cada una** (con el bot que la elige siempre): Huerto extra, victorias con 4 en la alta, del 89 al 72%; Granero, qué se le da a la bestia y cuánto se dispara; Faroles, lo que hay que disparar, que baja; Abono, el tiempo sin nada que hacer de día.
- **La memoria para el sonido estaba llena** (59,8 de 60 MB) y los tres sonidos nuevos no cabían. El rumor, la carrera y el dolor de la bestia, que se oyen con segundos de por medio, pasaron de tres tomas a dos.
- **El código que se descarga, también** (200 kB). Se quitó lo que nadie usaba: el cargador de hojas de dibujos de Pixi y la grabadora de partidas, que en la página apuntaba cada partida en solitario sin que nadie pudiera leerla.

Relacionado: [savia y mejoras](sap-and-upgrades.md), [más huertos cuanta más gente](beds-by-team.md), [núcleo sin decisiones reales](core-loop-needs-scarcity.md).
