# Auditoría: simulación y red

Fecha: 26 dic 2026. Repositorio sin modificar; experimentos en una copia ya borrada. Scripts en `sim-net-repro/` (`node <script>`; `CE=<raíz>` para apuntar a otra copia; por defecto usan el repo real, solo lectura).
Tamaños por volumen de cambio: **S** hasta ~100 líneas, **M** 100-400, **L** más de 400.

## Veredicto

La base de red es buena y se conserva: servidor autoritativo, predicción por input, snapshot completo sobre WebSocket, host compartido con el modo solo. Lo que hay que cambiar ya es **cómo se añade contenido**: hoy un cultivo y un parásito nuevos pasan tipos y pruebas y aun así rompen el juego, y casi todo obliga a tocar los mismos 5 archivos. Además hay dos fallos que arreglar antes de publicar el servidor de prueba: un mensaje anónimo tumba el proceso entero, y un solo corte de red deja al jugador con más retraso el resto de la partida.

**Orden de ejecución propuesto** (en serie: tocan los mismos archivos)
1. Hallazgos 5 y 6 (caída del servidor, cola de inputs). Pequeños e independientes.
2. Hallazgo 4 (grabar y repetir): es la red de seguridad de los pasos siguientes.
3. Hallazgo 1 (contenido por archivos), **un solo agente**, sin cambiar comportamiento: el hash de las repeticiones debe salir idéntico.
4. Hallazgos 2 y 3 (estadísticas por jugador; órdenes y estado de partida).
5. A partir de ahí, contenido en paralelo. Hallazgos 7 a 11 cuando convenga dentro de la fase 1.

---

## Hallazgos, por coste de retrasarlos

### 1. El contenido se identifica por posición numérica y su lógica vive en cadenas de `if` · L

**Prueba (`09-add-crop-data-only.diff` + `.mjs`).** En una copia añadí solo datos en `config.ts`: cultivo Cebolla (id 3), parásito Babosa (6), Cebolla despierta (7). `tsc` sin errores y 15/15 pruebas en verde. Resultado en ejecución:

| Acción | Qué ocurre |
|---|---|
| Usar cebolla | Lanza una **bomba de calabaza** (`useCrop` termina en `else`) |
| Cosechar cebolla | El almacén pasa a **`NaN`** (`stock = [6,3,1]` fijo) |
| La cebolla despierta | Aparece una **Babosa** (`EnemyKind.Corn + crop`) |
| Matar una Babosa | Suelta **6 cebollas** (`kind >= Corn` significa "planta despierta") |
| Matar la Cebolla despierta | **Excepción** en `killEnemy`, que hoy tumba el servidor (hallazgo 5) |

Dos límites de codificación seguros en la 1.0 (`01-sim-protocol.mjs`):
- **A1:** el tipo de enemigo viaja en 4 bits (16 valores). La 1.0 necesita 8 parásitos + 10 plantas despiertas + 3 jefes = **21**. Enviar `kind=18` llega como `kind=2` con ataque en preparación.
- **A5:** `decodeSnapshot` lee 3 existencias fijas y `encodeSnapshot` escribe las que haya. Con 4, todo lo posterior se desalinea (0 jugadores, bancal en etapa 5) sin lanzar error.

**Qué toca hoy cada función** (recuento leyendo el código, incluye arte y sonido):

| Función de la 1.0 | Archivos | Puntos que hay que conocer |
|---|---|---|
| Cultivo + arma | 9: config, world, protocol, game, view, art, audio, index.html, bot | 3 constantes de recuento, `stock`, `useCrop`, `Shot`, `think`, 4 sumas o comparaciones con `EnemyKind.Corn`, sorteo `random()*2`, `ENEMY_SPRITE`, `SHOT_SPRITE`, predicción solo de maíz, bot `% 3` |
| Parásito | 5-6: config, world, view, art, audio (y protocol al pasar de 16) | `think`, umbrales de `stepSpawns`, 2 listas paralelas |
| Jefe de 3 fases | 8: config, world, protocol, game, view, art, audio, hud | `Enemy` no tiene fase; `windup` viaja como bit; empuje, quemadura, separación y tope de 48 le afectan igual que a un bicho; la victoria solo mira `distance` |
| Bioma | 8: config, world, host, protocol, view, art, hud, main | Tiempos, aparición y suelo son globales; `restart()` crea `World(seed)` sin más contexto |
| Mejoras por jugador | 10: config, movement, world, protocol, host, rooms, net, game, hud, main | Hallazgo 2 |
| Habilidad de personaje | 12: las anteriores menos config, más input, view y art | Un campo nuevo en `Mover` se copia en 5 sitios (interfaz, `createMover`, `copyMover`, codificar, decodificar) |
| Votar ruta | 9: world, protocol, host, rooms, net, game, hud, main, index.html | Hallazgo 3 |

**Colisión real:** dos agentes con dos cultivos chocan en `config.ts`, `world.ts`, `protocol.ts`, `view.ts` y `art.ts`. Lo peor no es el conflicto de texto: ambos eligen el id 3 y la fusión puede salir limpia y mal.

**Recomendación: la estructura mínima.**

```
shared/src/content/
  ids.ts            ids de red explícitos, RESERVADOS HOY para los 10 + 8 + 3 (+ biomas, mejoras); nunca se reordenan
  crops/corn.ts …   CropDef: datos, use(w, p, input), awakened: EnemyId, shots?(stats, aim) para predecir
  enemies/tick.ts … EnemyDef: datos, family: 'parasite' | 'awakened' | 'boss', drops, think(w, e)
  index.ts          CROPS y ENEMIES como Record<Id, Def> exhaustivos
shared/src/systems/ players, plots, spawns, enemies, projectiles, pickups (world.ts queda como estado + orden de pasos)
client/src/looks/   Record<EnemyId, EnemyLook>, Record<ShotId, ShotLook>, Record<EventId, EffectLook>
```

| Pieza | Función del diseño que la justifica |
|---|---|
| Un archivo por cultivo y por enemigo | 7 cultivos, 7 plantas despiertas, 5 parásitos y 3 jefes por añadir en paralelo |
| `Record` exhaustivo en vez de listas | Olvidar un sprite o una IA pasa a ser error de `tsc`, que hoy no avisa |
| `family` en vez de `>= Corn` | Los jefes no son ni parásitos ni plantas |
| `systems/` | Bioma (aparición, crecimiento) y mejoras (proyectiles) tocan sistemas distintos; el README ya pide dividir |
| `looks/` | El arte definitivo de la fase 3 no debe chocar con la simulación |

En el protocolo: tipo de enemigo en su propio byte, marcas en otro, y un byte `extra` (fase del jefe o progreso del ataque). Son 2 B más por enemigo. Existencias con contador delante.

**Trampa que hay que quitar en el mismo paso (C1, `11-…mjs`):** `stepProjectiles` y `stepPickups` hacen `this.x = this.x.filter(...)`. Lo que se cree dentro del recorrido se pierde: una munición que suelta 6 fragmentos al impactar deja **0**. Lo sufrirán la primera mutación de metralla y el primer jefe. Basta con una lista de pendientes que se vuelca al final.

### 2. Las estadísticas del jugador son constantes globales, también en la predicción · M

`stepMover` lee `PLAYER.speed`, `dashCooldown`, `fireCooldown`… de un `const` global; el cliente además lee `PEBBLE` y `CORN_SHOT` para los disparos predichos. No hay dónde poner "este jugador corre un 15% más".

**Prueba (`10-upgrade-desync.mjs`).** Con 150 ms, una mejora de velocidad y cadencia que solo conoce el servidor convierte la corrección por snapshot de 0,1 px (p95) a **1 px continuo**, máximo 1,6. No es grave a la vista. Por lectura del código, además, los disparos predichos seguirían la cadencia antigua (no medido).

**Recomendación.** Una función pura `computeStats(character, upgrades): PlayerStats` en `shared`, y `stepMover(mover, input, stats, canUse)`. Por la red viajan los **ids** de personaje y mejoras, no los números; ambos lados calculan lo mismo. `Mover` se codifica desde una única lista de campos. Hoy son pocas llamadas; después de 30 mejoras y 4 habilidades sería reescribir cada una.

### 3. No hay un camino para decisiones ni para estado de partida poco frecuente · M

Cada orden nueva se reparte a mano en `ClientMessage`, `rooms.ts`, `LocalLink.send`, `GameHost` y `World`, y el modo solo **duplica** ese reparto. Voto de ruta, elección 1 de 3 y selección de personaje son tres órdenes de este tipo. Tampoco hay sitio para bioma, votos o mejoras activas salvo meter bytes en el snapshot, justo donde dos agentes se pisan.

**Recomendación.**
- `parseCommand(text)` validado en `shared` y un único `host.command(playerId, cmd)`, usado igual por servidor y modo solo. Las órdenes entran en el registro del hallazgo 4.
- Regla de protocolo: **posiciones a 15 Hz en binario; lo que cambia pocas veces, en un mensaje JSON `run`** (bioma, votos, personajes, mejoras), enviado al cambiar y al entrar o reconectar. TCP garantiza el orden.
- `new World(seed, setup)` con bioma y personajes, para que `restart()` no los pierda.
- Una fase o subfase explícita para "eligiendo camino", con tiempo límite y regla para ausentes.

### 4. Grabar y repetir partidas: ya casi existe y es barato · S

**Prueba (`08-replay.mjs`).** Semilla + registro de lo que entra en `World` (`addPlayer`, `removePlayer`, `start`, `applyInput`): **20/20 partidas idénticas** comparando un hash del estado completo cada 10 s, 8 de ellas con abandono y entrada tardía. Una partida de 4 jugadores y 6 minutos ocupa 340 kB (132 kB con gzip) y se repite en **26 ms**. La única llamada a `Math.random` en `shared` es la que genera la semilla.

**Merece la pena para agentes:** un fallo de un grupo de prueba se convierte en un archivo ejecutable; las refactorizaciones de los hallazgos 1 a 3 se demuestran con el mismo hash; dos equilibrios se comparan con las mismas semillas.

**Recomendación.** `GameHost` graba siempre en memoria y el servidor guarda el registro si la sala lanza un error. En CI, comprobar "grabar = repetir". No fijar hashes de referencia permanentes: cada ajuste de equilibrio los rompería. Reglas para agentes: en `shared`, nada de `Math.random`, `Date` ni estado fuera de `World`.

Límite: probado solo en Node 22. `Math.sin/cos/atan2` pueden variar entre motores, así que una partida grabada en Firefox podría divergir en Node (**no verificado**). No afecta al juego en red, donde manda el servidor.

### 5. Un mensaje anónimo mata el proceso; una excepción en una sala detiene todas · S, antes de publicar

**Prueba (`03-crash-server.mjs`, servidor real).** `{"t":"join","code":{"toString":null,"valueOf":null}}` hace lanzar a `String(msg.code)` (`rooms.ts:73`). No hay captura: el proceso sale con código 1 y todas las partidas se pierden. **B2:** si `world.step()` lanza en una sala, las siguientes del mapa no avanzan; en el servidor real la excepción sale de `setInterval` y también tumba el proceso. Con agentes añadiendo contenido, esto pasará.

**Recomendación.** Validar tipos en `parseCommand`; `try/catch` por sala en `RoomManager.step` que cierre solo esa sala, avise a sus clientes y guarde la repetición; captura en el manejador de mensajes.

### 6. La cola de inputs no se vacía: el retraso se acumula y no baja nunca · S, antes de las pruebas con personas

**Prueba (`05-netsim.mjs`: `Game` y `GameHost` reales, red virtual).** 80 ms de ida y vuelta, un solo corte de 300 ms:

| | Antes del corte | Desde 5 s después hasta el final (100 s) |
|---|---|---|
| Actual | 50 ms hasta aplicarse el input | **183 ms** |
| Con el arreglo | 50 ms | 50 ms |

Causa: tras gastar el margen de 6, `budget` gana 1 y gasta 1 por tick, así que `catchUp = 2` no vuelve a ejecutarse. Un reloj de cliente un 0,2% rápido (exagerado a propósito) sube de 67 a 248 ms en 3 minutos. El jugador no lo nota al moverse, porque se predice; lo nota en plantar, dañar y esquivar.

**Recomendación.** Arreglo probado en `fix-standing-queue.diff` (5 líneas, 15/15 pruebas): si la cola no baja de 2 durante medio segundo, permitir un input extra. Contrapartidas: un tramposo corre como mucho un 6,7% más, y con ±30 ms de variación el 18% de los ticks quedan sin input (0% antes), lo que puede hacer algo menos fluido al jugador **visto por los demás**. Conviene ajustar el umbral a la variación medida.

### 7. Salir, recargar y desconectarse son lo mismo, y lo paga el equipo · S-M

`02-rooms.mjs`:
- **B3:** recargar la página pierde la sesión (solo vive en memoria). En sala de 4, volver a entrar da `full` durante **50 s**.
- **B4:** quien se va, incluso con el botón Salir, deja un cuerpo 45 s. En la noche 3 cae 3 veces y cuesta **41 de los 240** de vida de la bestia (media de 20 semillas; el compañero no lo levanta).
- **B10:** con asientos libres, volver con el código crea un segundo personaje con la vida llena y el juego cuenta 3 jugadores para la dificultad siendo 2.
- **B8:** `moving` queda en `true` al desconectarse (solo visual).
- **C2:** con la pestaña oculta, el personaje queda quieto y puede caer. La vuelta es limpia: error de 0,02 px y sin avalancha de efectos.

**Recomendación.** Token en `sessionStorage` y reanudar al recargar; mensaje `leave` que libere el asiento al instante; jugador ausente = intocable, ignorado por enemigos y fuera del cálculo de dificultad. Ese estado "ausente" lo necesitan también los votos.

### 8. El cliente no detecta una red muda · S

**Prueba (`04-blackhole.mjs`, `RemoteLink` real tras un proxy).** Si la red deja de entregar sin cerrar el socket, tras **60 s** sin snapshots el cliente no ha hecho nada. El servidor sí lo detecta (ping cada 10 s) y libera el asiento 45 s después, así que al reaccionar puede que ya no haya sitio al que volver. Además, los 8 reintentos suman ~26 s de espera y el asiento dura 45.

**Recomendación.** Sin snapshot durante 3 s, cerrar y reanudar. Reintentar mientras dure el asiento.

### 9. Sin versión de protocolo · S

El hallazgo A5 muestra que dos versiones distintas no fallan: decodifican basura. Ocurrirá en cada despliegue con pestañas abiertas y entre ramas de agentes. **Recomendación:** `v` en `create`, `join` y `resume`, y error `outdated` que pida recargar. Cuanto antes entre, menos clientes sin versión habrá.

### 10. La dificultad deja de crecer hacia el día 4 con 4 jugadores · M, junto con biomas y jefes

**Prueba (A7).** Coste de enemigos por noche:

| 4 jugadores | Previsto | Aparece matando todo al instante | Aparece sin matar nada |
|---|---|---|---|
| Día 1 | 93 | 94 | 61 |
| Día 3 | 201 | 202 | 65 |
| Día 4 | 255 | **236** | 65 |
| Día 8 | 470 | **236** | 65 |
| Día 16 | 902 | **236** | 65 |

Hay como mucho una aparición cada 8 ticks, y `stepSpawns` descuenta el coste aunque el tope de 48 rechace al enemigo. Una partida de 25-35 minutos son 14-20 días de 105 s: la mayor parte sería plana. **Recomendación:** no gastar presupuesto en apariciones rechazadas; crecer por composición y élites, no por número; tabla de aparición por bioma y día en datos.

En el mismo sitio, `spawnEnemy(force)` se salta el tope sin límite. En un caso extremo y artificial (24 bancales siempre plantados, nadie mata, bestia inmortal) llegué a **978** enemigos; con 256 o más el contador u8 da la vuelta y el cliente decodifica basura o lanza (A2). Falta un tope duro, por ejemplo 96, y limitar el contador al codificar.

### 11. Abuso del servidor público · S, antes de la beta

- **B5:** 200 mensajes `create`, sin mantener conexiones, dejan el servidor en `busy` al menos 45 s para todos.
- **B6:** sin límite de intentos por conexión, encontré una de 50 salas en 63.000 intentos y 31 ms de CPU. Con códigos de 4 caracteres, un extraño puede entrar por fuerza bruta.
- **A6:** en la sala de espera un cliente modificado puede vaciar el almacén (`[6,3,1]` a `[0,0,0]`) antes de empezar, porque `applyInput` no mira la fase.
- **B7:** cualquiera inicia o reinicia, y al reiniciar los demás pierden el resumen final. Es decisión de diseño, no fallo.

**Recomendación.** Límite de mensajes por conexión y de salas por IP, borrar al momento las salas sin nadie que nunca empezaron, e ignorar acciones fuera de `Playing`.

---

## Red en malas condiciones

`05-netsim.mjs`, 60 s por caso. La pérdida se modela como retransmisión TCP que retrasa todo lo posterior; es un modelo, no una red real.

| Red | Input aplicado p50 / p95 | Imagen congelada | Corrección p99 |
|---|---|---|---|
| 80 ±10 ms | 50 / 50 ms | 0% | 0,1 px |
| 150 ±30 ms | 117 / 117 ms | 0% | 0,1 px |
| 150 ±30 ms, 1% pérdida | 217 / 283 ms | 1,9% | 0,1 px |
| 200 ±60 ms, 2% pérdida | 317 / 383 ms | 4,7% | 0,1 px |
| 80 ms, cortes de 400 ms cada 5 s | 250 / 317 ms | 6,2% | 3,2 px |

La predicción es sólida: ningún salto de más de 48 px. El objetivo de 150 ms se cumple. Parte del retraso de las filas con pérdida es el hallazgo 6. Mejora posterior y sin prisa: que el búfer de interpolación (133 ms fijos) crezca con la variación medida.

### ¿Snapshot completo a 15 Hz por WebSocket para la 1.0? Sí

`06-scale.mjs`, con entidades en movimiento; incluye cabeceras TCP/IP:

| Escena | Bytes, media / p95 | kbps por cliente | 50 salas llenas | CPU por tick, 50 salas (p50 / p99, de 33,3 ms) |
|---|---|---|---|---|
| Prototipo, noche cargada (20 enemigos) | 788 / 886 | 102 | 20 Mbps | 0,9 / 1,8 ms |
| 1.0 pico (49 enemigos, 60+ disparos, 30 objetos) | 1518 / 1709 | 189 | 38 Mbps | 2,0 / 3,0 ms |
| 1.0 jefe (73, 120+, 50) | 2339 / 2560 | 288 | 58 Mbps | 2,6 / 4,5 ms |

- La columna de CPU es simulación más codificación, sin sockets. **Servidor real (`07-load.mjs`):** 50 salas y 200 clientes de noche con el contenido actual usan el **9% de un núcleo** y 152 MB, a 3000 snapshots/s con p99 de 82 ms entre snapshots (nominal 67). Medido en esta máquina con cliente y servidor juntos; un VPS pequeño será más lento.
- **El presupuesto de 1,4 kB se superará.** Sobre TCP partir en dos paquetes no es un precipicio. Cambiaría el objetivo a **p95 < 2,5 kB y < 300 kbps por cliente**, medido en CI con una escena fija.
- El coste real es el tráfico: con 50 salas siempre en pico, 17-26 GB por hora. Conviene mirar el precio de salida de datos al elegir alojamiento.
- Si hiciera falta reducir: enviar cada disparo una vez, al nacer, baja un 36-44% en las escenas de la 1.0. `deflate` solo un 15%. Queda encerrado en `protocol.ts`, así que **puede esperar** si se respeta una regla desde ya: la trayectoria de un proyectil depende solo de su nacimiento (sin teledirigidos; si un jefe los necesita, que sean enemigos).

---

## Dejar como está

| Qué | Por qué |
|---|---|
| Servidor autoritativo + predicción por input | Corrección de 0,1 px hasta 200 ms. Enviar inputs de más no acelera |
| Snapshot completo, sin deltas | CPU y bytes sobran a escala 1.0; no puede desincronizarse, y así es fácil de depurar para agentes |
| WebSocket | A 200 ms y 2% de pérdida congela un 4,7%. WebRTC o WebTransport añaden despliegue y depuración que un cooperativo entre amigos no necesita |
| `GameHost` compartido con el modo solo | Un único camino de reglas; hace baratas las pruebas y las repeticiones |
| Simulación a 30 Hz, colisiones O(n²) | 50 salas con 73 enemigos: 4,5 ms p99 de 33,3 |
| Objetos simples en `World` | Un ECS no resuelve ninguna colisión real y complica leer el estado. Ya se puede clonar con `structuredClone` |
| Un solo proceso Node | De sobra para las 50 salas objetivo; basta aislar fallos por sala |
| Posición int16 a 1/16 px | Alcance de ±2048 px con una arena de 300 |
| Ids u16 compartidos | Dan la vuelta a los 17 min en el peor caso, pero para chocar haría falta una entidad viva todo ese tiempo |
| `seq` manipulado (B9) | Solo bloquea al propio tramposo |
| Entrada tardía y salida a mitad de partida | Correctas en la simulación; los problemas son los del hallazgo 7 |
| Eventos como cosméticos sin garantía | Correcto mientras ninguna regla dependa de ellos. Máximo visto en 40 partidas de bots: 19, con tope de 200 |

## No verificado

- Divergencia numérica entre motores de JavaScript al repetir partidas.
- Conexión lenta: `MAX_PENDING` de 64 kB equivale a ~2 s de snapshots de jefe atrasados antes de descartar, más lo que retenga el sistema. Parece alto; no lo medí.
- Crecimiento de memoria si un cliente anónimo provoca errores y no lee las respuestas (`sendJson` no mira `pending()`).
- Comportamiento en redes móviles reales y en el alojamiento elegido.
- No hay manejo de `SIGTERM`: por lectura del código, un despliegue corta todas las partidas.
