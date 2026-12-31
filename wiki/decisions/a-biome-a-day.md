# Cada día, un bioma (issue #133)

Cómo es hoy está en [el diseño](../../docs/DISENO.md#los-biomas-cada-etapa-otra-apuesta). Aquí, qué se midió y qué se descartó. Desde el 31 dic 2026 no cambia cada día sino [cada etapa](three-stretches.md). Todo en la dificultad alta, con 200 partidas por casilla si no dice otra cosa y de 1 a 4 jugadores.

- 2026-12-30, **un bioma cambia el paso de la planta, no sus plazos:** lo que se suma es su propio tiempo, así que al cambiar de bioma ninguna salta de fase y el progreso que viaja vale en todos. El sitio único es `paceOf`.
- 2026-12-30, **el aviso no se toca:** el ticket pedía que la madura aguantara más o menos, y eso se aplica solo a la fase madura. Un aviso más corto en el volcán quitaría tiempo para reaccionar, no para decidir.
- 2026-12-30, **tierras heladas, crecer × 1,25 (lo que pedía el ticket) no salió:** la comida escasea, y ahí gana plantar solo maíz (58 45 86 65 frente a 23 2 32 27 de `adaptativa`). Pasa lo mismo que al [subir el hambre](beds-by-team.md).
- **La mitad era culpa del bot,** que plantaba mal cuando faltaba comida: [abajo](#el-bot-plantaba-mal), qué cambió.
- **La otra mitad, el número:** con el bot nuevo y × 1,25 (100 partidas), `adaptativa` 46 61 94 87, `sinChile` 61 50 93 81 y `maiz` 59 52 85 68. Con × 1,15 ninguna regla fija gana más de lo que explica el azar.
- **Por qué cuesta tanto aguantar × 2:** la inquieta rinde el doble, y esperar a que lo esté cuesta el doble. Con crecer × 1,05 ya se pasaba de ganar casi siempre a 50 30 80 68 (60 partidas, bot antiguo).
- **Por eso mismo el volcán sale fácil:** el doble llega antes. Subir crecer de × 0,7 a × 0,95 no lo cambia (de 95 a 100 siempre). Quien juega peor sí lo nota, a favor: `medio`, 10 29 96 100 frente a 2 0 7 62 en el bosque.

Con la [bestia contenta](content-beast.md), que hace crecer un 4% más deprisa en todos los biomas, semilla 0. Entre paréntesis, la mejor de `madura`, `inquieta`, `maiz`, `sinChile` y `nidosYa`, las que se le acercaban:

| `adaptativa` (la mejor regla fija) | 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| Bosque | 99 (100) | 95 (96) | 99 (100) | 98 (99) |
| Volcán | 100 (100) | 97 (99) | 100 (100) | 100 (100) |
| Tierras heladas | 83 (86) | 73 (72) | 95 (97) | 96 (95) |
| Uno distinto cada día | 99 (100) | 96 (97) | 100 (99) | 99 (100) |

- **En la partida normal** (300 partidas), `medio` gana 63 100 100 100 con un bioma distinto cada día y 67 100 100 100 en el bosque: dentro de la banda de quien juega solo (60-75).
- **Lo que se acepta:** solo o en pareja, el hielo es bastante más duro que el resto. Una partida normal pasa allí un día de cada cuatro y no se nota en el total. Se sigue en el issue #141, igual que el volcán.
- **Lo que decide el jugador cambia:** `adaptativa` cosecha unas 69 unidades maduras y 55 inquietas en el bosque, 24 y 53 en el volcán y 195 y 22 en el hielo.

## El bot plantaba mal

- 2026-12-30, **qué hacía mal `adaptativa`:** daba tanto valor a tener con qué abrir nidos que plantaba calabazas y chile aunque faltara comida, y dejaba de plantar maíz en cuanto lo que venía llenaba el almacén, sin contar lo que se gasta mientras crece.
- **Qué hace ahora:** cuenta ese gasto y lo que cada planta ocupa su parcela, y abre nidos con 10 s de comida de reserva en vez de 22.

Con las mismas reglas (bosque, bestia contenta) y 200 partidas; las dos primeras, semillas 0 y 1:

| | Bot de antes | Bot de ahora |
|---|---|---|
| `adaptativa` | 93 87 100 98 y 95 91 99 97 | 99 95 99 98 y 99 95 100 98 |
| `sinChile` | 98 72 72 66 y 98 71 76 66 | 100 96 100 97 y 99 98 100 98 |
| `adaptativa`, noches × 1,3 | 80 23 51 27 | 93 61 82 76 |
| `maiz`, noches × 1,3 | 66 56 39 36 | 66 57 42 42 |
| `adaptativa`, en el hielo | 21 16 62 61 | 83 73 95 96 |

- **La alta ya no distingue una estrategia mejor:** `adaptativa` está en el techo.
- **No darle chile a la bestia ya no cuesta nada en la alta.** Los 20 o 30 puntos que perdía `sinChile` en equipo eran del bot, no de la regla.
- **Con noches un 30% más grandes sí se distingue,** y ahí se ve que el cambio es real: el bot de antes perdía contra plantar solo maíz con 2 y con 4. Se mide con `--variante "NIGHT.base=10.4; NIGHT.perDay=14.3"`.

Relacionado: [una bestia contenta](content-beast.md), [biomas y última noche](biomes-and-last-night.md), [más huertos cuanta más gente](beds-by-team.md), [la bestia nota lo que come](what-the-beast-eats.md).
