# Auditoría: cliente y entorno de agentes

26 dic 2026. Medido sobre una copia; esta auditoría no tocó el repositorio original. Durante el trabajo apareció en él un `.git` (13:08) creado por otra sesión; no lo he revisado. Tamaños: S = menos de medio día, M = 1-2 días, L = más.

## Veredicto

**El motor de render aguanta el volumen de la 1.0 y no hay que cambiarlo.** Lo que se encarece con las semanas es lo que lo rodea: la instalación con pnpm está rota, dos worktrees se pisan los puertos sin avisar, nada impide que la simulación use el DOM, y cada cultivo o enemigo nuevo obliga a editar los mismos archivos.

**Antes de abrir worktrees en paralelo:** hallazgos 1 a 4. **Antes de la fase 2:** 5 a 9. **El resto** puede esperar a su fase.

## Medidas

Equipo: gráfica integrada Intel Arrow Lake. Render real en headless con `--use-angle=gl --ignore-gpu-blocklist`; `UNMASKED_RENDERER` = `ANGLE (Intel, Mesa Intel(R) Graphics (ARL), OpenGL ES 3.2)`. Escena de estrés: 48 enemigos, 4 jugadores, 24 parcelas maduras, ~25-35 disparos y ~350-400 partículas, en modo solo (la página también simula).

| Medida | Resultado |
|---|---|
| CPU por cuadro, 1080p, GPU real | p50 0,5 ms · p95 2,0 · p99 2,5 |
| Igual, con CPU frenada x4 | p50 1,5 ms · p95 2,6 · p99 3,3 |
| Tiempo de GPU 1080p / 4K | p50 0,72 / 3,2 ms |
| Llamadas de dibujo | 2 de día, 3 en estrés |
| Basura generada | ~5 MB/s, más de la mitad dentro de Pixi; 19 GC menores en 15 s, el peor 1,1 ms, ninguno mayor |
| Fugas: 40 derrotas y reinicios | 4,9 MB (ciclo 10) a 5,1 MB (ciclo 40); oyentes 27 a 27; sprites estables |
| Arranque hasta juego listo (servidor local) | 94 ms; con CPU x4, 304 ms. Generar el arte: ~33 / 120 ms |
| **SwiftShader (software)**, 1080p | CPU p95 1,3 ms, pero 42 ms entre cuadros: en CI los fps no sirven |
| Firefox 162 | 60 fps en estrés, CPU p95 3 ms (reloj de 1 ms) |

**Firefox arranca y se juega:** menú, plantar, disparar, clic derecho, dash, derrota, reinicio y sala online, sin errores de consola. Falta oír el audio.

Límites: escena sintética, sin jefes; sesión de unos 45 s con 40 reinicios, no de horas; Safari, táctil real y portátiles antiguos sin probar. Arrow Lake es una gráfica reciente: una de 2018 irá bastante peor.

---

## Hallazgos, por lo que cuesta retrasarlos

### 1. pnpm no puede instalar el proyecto · S · bloquea todo
- `pnpm-lock.yaml` solo contiene la raíz: no incluye `pixi.js` ni `ws`. pnpm avisa de que ignora `workspaces`.
- Añadir `pnpm-workspace.yaml` **no basta**: con `--frozen-lockfile` da `ERR_PNPM_OUTDATED_LOCKFILE`; sin él, `@ce/shared@^0.1.0` se busca en npm y da **404**. Si alguien registrase el nombre `@ce/shared`, se instalaría su código.
- `node_modules` mezcla hoy restos de npm y pnpm, y por eso parece funcionar.

**Hacer** (probado: instala, tipos, 15 pruebas y build en verde): `pnpm-workspace.yaml` con `packages/*`; `"@ce/shared": "workspace:*"` en cliente y servidor; quitar `workspaces`; `"packageManager": "pnpm@11.17.0"`; borrar `package-lock.json` y `node_modules`; regenerar el lock; cambiar `npm run` por `pnpm` en scripts y README.

### 2. Puerta de calidad: `pnpm verify`, linter y formato · M
**Linter: oxlint. typescript-eslint no sirve hoy.** Probados ambos con TypeScript 7.1.2:
- `typescript-eslint` 8.77 se niega a cargar: «does not support TS 7.0». Su soporte de 7.1 es [experimental](https://github.com/typescript-eslint/typescript-eslint/issues/10940).
- `oxlint` 1.99 + `oxlint-tsgolint` 7.1.2000 funciona, incluidas las reglas con tipos (`no-floating-promises`), en 0,4 s. También admite reglas propias en JS (`jsPlugins`), probado.
- Hay que ignorar `**/node_modules/**` de forma explícita: sin ello analizó Pixi entero.

**Formato: oxfmt** (Prettier acepta su salida). **Hacerlo ahora, en un commit aparte:** con comillas simples y ancho 120, `view.ts` pasa de 439 a 617 líneas y `world.ts` de 601 a 791. Con ramas abiertas, ese commit choca con todas. Por eso los topes de tamaño deben fijarse *después* de formatear.

Salida propuesta, como en otro proyecto del autor: una línea por fase, registro completo en `.verify/<fase>.log`, parar en el primer fallo. Las fases sumadas tardaron unos 3 s.

### 3. Dos worktrees se conectan al servidor equivocado · S
Reproducido con dos copias:
- Vite salta solo al siguiente puerto, pero el proxy apunta fijo al 8787 (`vite.config.ts:4`): **el cliente de la rama B juega contra el servidor de la rama A, sin ningún error.** Un agente daría por bueno código que no ejecutó.
- Con `dev` completo, el servidor B muere por puerto ocupado.
- `host: true` publica además el servidor de desarrollo en la red local.

**Hacer:** puerto base derivado de la ruta del worktree, `strictPort: true`, proxy leído de la misma variable, `host` solo a petición. Para herramientas, `PORT=0`; hoy el servidor imprimiría «localhost:0» porque muestra `PORT` y no el puerto real (`server/src/index.ts:62`).

### 4. La simulación no está protegida · S
Un archivo en `shared/src` con `document`, `process`, `node:fs`, `Math.random` y `Date.now` **pasa el typecheck**: hay un único `tsconfig` con DOM y Node para todo. **Hacer:** un `tsconfig` por paquete; en `shared`, `lib: ["ES2023"]` y `types: []`. Probado: el código actual ya compila así. Ver la tabla de invariantes.

### 5. Añadir contenido toca siempre los mismos archivos · M
Un enemigo nuevo obliga a editar `config.ts`, `think()` en `world.ts`, `ENEMY_SPRITE` y varias condiciones por tipo en `view.ts`, `art.ts` y quizá `game.ts`. La 1.0 añade unas 15 entidades hechas por agentes en paralelo: serán conflictos constantes.
- El cliente depende del *orden* de los enums (`e.kind >= EnemyKind.Corn`, `ripe${crop}`).
- **Límite del protocolo:** el tipo de enemigo viaja en 4 bits (16 valores). La 1.0 necesita 8 parásitos + 10 plantas + 3 jefes = 21. Y `stock` se decodifica fijo a 3 cultivos (`protocol.ts:164`). Coordinar con el auditor de red.

**Hacer:** una ficha visual por entidad (`client/src/entities/<nombre>.ts`: clips, sombra, luz, sonidos, comportamiento visual) y que `view.ts` solo recorra fichas. Migrar las seis actuales sirve de prueba.

### 6. Arte y audio: que sean datos, no código · M
La costura existe (`assets.sprite(nombre)`), pero solo devuelve imágenes fijas. Falta: animación, ancla por sprite y conjunto por bioma. El caparazón, la cabeza y las patas van aparte.

**Recomendación única:** hojas PNG en `assets/<conjunto>/<entidad>.png` más un JSON con los clips (fotogramas, fps, ancla). `pnpm assets` las empaqueta en un WebP sin pérdida por conjunto, con el formato de spritesheet de Pixi. El render pide `clip(entidad, acción)`. El arte actual se exporta a ese formato y convive con el definitivo; el caparazón sigue generado por código y cambia de paleta por bioma.

| Descarga | Presupuesto | Base |
|---|---|---|
| Código, estilos y fuente | ≤ 200 kB | Hoy ~155 kB con gzip |
| Atlas común, 1024x512 | ≤ 100 kB | ~0,15 B/px medido en los sprites actuales |
| Atlas por bioma con su jefe, 1024x1024 | ≤ 120 kB | Igual; se carga al acercarse |
| **Inicial (común + bioma 1)** | **≤ 420 kB** | Cumple los 500 kB del diseño |
| Música por bioma: 2 capas de 48 s, Opus 64 kbps | ≤ 800 kB | Cálculo; después de empezar a jugar |

- **Atlas:** el de 512x512 usa hoy 142 filas de 512 (12% del área); no aprieta, pero al llenarse lanza una excepción *al arrancar*. El empaquetado en build convierte eso en fallo de CI.
- **Memoria de la música:** una capa de 48 s descomprimida ocupa ~18 MB. Liberar la del bioma anterior.
- **Audio:** los efectos sintetizados pesan cero y se quedan. Falta separar volumen de música, efectos y general, porque hoy todo va a un `master`.

**Licencias:**
- [Ninja Adventure](https://pixel-boy.itch.io/ninja-adventure-asset-pack): **CC0**, etiquetado 16x16, con 50+ personajes, 30+ monstruos, 9 jefes, 37 temas y 100+ efectos. La mejor base si se usa un pack.
- [Kenney](https://kenney.nl/support): CC0 según resultados de búsqueda; su web rechazó la consulta directa. Confirmar en el archivo de licencia de cada pack.
- [Sprout Lands](https://cupnooble.itch.io/sprout-lands-asset-pack): la versión gratuita **prohíbe uso comercial**; la de pago (desde 3,99 USD) lo permite, pero no redistribuir. No subirlo a un repositorio público.
- Registrar origen y licencia de cada archivo en `assets/LICENCIAS.md`.

Plantas despiertas, bestia y cultivos conviene hacerlos propios: son la identidad del juego y ningún pack los trae.

### 7. No hay sistema de pantallas ni textos separados · M
- `main.ts` reparte el estado entre variables globales y un único diálogo reutilizado. Vienen votación, mejoras, personajes, tutorial, opciones y pausa.
- **Durante la partida no hay forma de salir.** Si la sala se pierde, quedan cero botones visibles y el aviso «Recarga la página» (comprobado).
- Hay unos 80 textos (recuento aproximado) repartidos por `main`, `game`, `hud`, `index.html` y `config.ts`, con frases montadas por trozos (`Plantar ${nombre}`), que en inglés se rompen.

**Hacer:** una pantalla activa a la vez con `abrir/cerrar`, sin framework; `textos/es.ts` tipado y `en.ts` con las mismas claves, de modo que olvidar una sea error de tipos. Los nombres salen de `config.ts`.

### 8. Entrada: buen protocolo, mala frontera · S ahora, M con mando y táctil
Lo que viaja por red ya sirve: movimiento analógico y punto de mira. Lo que falla es el cliente:
- `Game` lee `mouseX/mouseY` y los convierte. Un mando no tiene ratón.
- Teclas fijas en 13 líneas, incluidas las pistas («E · Plantar»), y además en el HTML.
- En táctil, `pointercancel` no se atiende: **el disparo se queda pulsado** (reproducido). Tampoco hay `touch-action`.

**Hacer ahora:** `controls.sample(jugador)` devuelve la intención completa (mover, mira en el mundo, botones, cultivo), y una tabla `acción → teclas` de la que salen también las pistas. Mando, táctil y reasignación pasan a ser fuentes nuevas, sin tocar `Game`.

### 9. Cada pantalla ve un trozo distinto del mundo · S
`view.ts:150` redondea la escala: con 494 px de alto se ven 494 unidades; con 496, 248. En pantallas normales va de 300 (1440x900) a 384 (1366x768). En vertical (390x844) se ven 156 de ancho. El radio de una avispa es ~105, así que en algunas ventanas ataca desde fuera.

**Hacer:** garantizar siempre 640x360 unidades visibles, con escala entera hacia abajo y un máximo; pedir girar el móvil. Es el contrato con el que se diseñarán jefes y avisos. De paso:
- **HUD:** mide 19 px fijos; en 4K sin escalado queda diminuto y en 640x360 tapa buena parte. Escalarlo con el mundo y añadir ajuste de tamaño.
- **Cambio de zoom o monitor:** la resolución se fija al arrancar; al pasar de 1x a 2x el lienzo siguió en 1280x720 (borroso). Actualizarla en `resize`.

### 10. Con 48 enemigos no te encuentras · M
Es el único problema del estrés, y es visual. Las luces se suman *encima* de los personajes: en el centro todo se quema a blanco y jugadores y enemigos se confunden. **Hacer:** mapa de luz multiplicado sobre el mundo, con los avisos de ataque y los jugadores por encima. Decidirlo antes del arte definitivo, porque cambia cómo se ven todos los colores.

Legibilidad: el texto claro sobre las barras tiene contraste 1,9 (verde), 2,0 (naranja) y 3,2 (rojo); el mínimo es 4,5. La sombra ayuda, pero conviene texto oscuro o fondo. A los compañeros solo los distingue el color: añadir nombre o símbolo, y su vida en el HUD.

### 11. Sin WebGL el juego se ve roto en vez de avisar · S
Pixi cae al render Canvas y pinta el mundo quemado, a «60 fps» y sin error. **También engaña a los agentes:** Chrome headless sin opciones no tiene WebGL aquí, así que sus capturas saldrían mal. **Hacer:** `preference: ['webgl']` (probado: entonces falla de forma clara), capturar ese error con un mensaje, y que la herramienta de capturas compruebe el renderer.

### 12. Publicación · S, antes de la prueba pública
- El servidor no comprime: envía 477 kB donde bastarían unos 155.
- El plan incluye itch.io, pero el cliente abre el WebSocket contra `location.host` y usa rutas absolutas: alojado allí, el online no conectaría. Hacen falta `VITE_SERVIDOR` y `base: './'`, o que itch solo enlace.

---

## Entorno: qué traer de otro proyecto del autor

| Traer | No traer |
|---|---|
| `verify` con resumen corto y registros por fase | Trinquetes de deuda y su merge driver (~560 líneas de scripts, sin contar pruebas): aquí no hay deuda heredada |
| AGENTS.md corto (44 líneas) con la puerta obligatoria | CODING_STANDARDS de 271 líneas: basta con ~60 |
| Reglas de lint cuyo mensaje dice qué hacer | Sus ~14 reglas propias: empezar con 1 o 2 |
| Recursos por worktree derivados de su ruta | Dos ramas de larga vida y guardia de producción |
| CI con los mismos comandos que en local | Docker smoke, matriz de servicios, Playwright con vídeos |
| Regla de «sin atajos» | Tres idiomas: código en inglés, textos y docs en español |

**AGENTS.md:** las dos decisiones que toda mecánica debe reforzar; mapa de paquetes; comandos y su salida; los invariantes; «no declares hecho sin `pnpm verify` y, si se ve, sin mirar una captura»; límites de la máquina (`--maxWorkers=2`, nada pesado en `/tmp`).

**CI:** `pnpm install --frozen-lockfile`, `pnpm verify`, `pnpm ver humo` y `pnpm medir --ci`. **Hook:** solo formato y lint en pre-commit; el resto en CI.

## Herramientas para agentes

Tres comandos nuevos además de `verify`. Base: `puppeteer-core` 26.3, probado aquí con el Chrome **y** el Firefox instalados, sin descargar navegadores. Un prototipo (build, servidor, Chrome, avanzar 62 s simulados hasta la noche y capturar) tardó **1,6 s**. Como el servidor ya sirve el build, sobra Vite: un puerto por ejecución y ningún choque.

**`pnpm ver <escenario>`** · M · jugar y mirar
```
pnpm ver noche-48 --pasos "mover:d:500 usar:3 captura" --red 120,20 --navegador firefox --tam 1280x720
ok noche-48 · webgl real (Intel) · semilla 7 · fase=jugando día=2 enemigos=48 vida=212
capturas .verify/ver/noche-48/01.png · estado.json · consola.log (0 errores) · servidor.log (0 errores)
```
- **Escenarios:** funciones con nombre en `shared` que preparan un `World` con semilla; los usan también las pruebas. Mínimos: `humo`, `granja`, `noche-48`, `jefe`, `derrota`, `cuatro-jugadores`. Avanzan la simulación sin esperar tiempo real.
- **Pasos:** lista cerrada (`mover`, `apuntar`, `disparar`, `usar`, `interactuar`, `esquivar`, `esperar`, `captura`). Sin JavaScript libre.
- **`--red ms,variación`:** proxy interno que conserva el orden (el `delay.mjs` actual no admite variación sin desordenar) y añade parones, que es como TCP muestra una pérdida.
- Falla si hay error de consola, si no hay WebGL o si el servidor registra un error. Cierra siempre sus procesos.
- El acceso a la partida va en un build de prueba aparte, nunca en producción.

**`pnpm medir`** · S · presupuestos de rendimiento y descarga
```
cpu p95 2.0/4.0 ms ok · dibujo 3/12 ok · basura 5.0/8.0 MB/s ok · fugas 0 ok
descarga 155/200 kB ok · atlas común 0/100 kB ok
```
Con `--ci` (software) solo juzga llamadas de dibujo, descarga, fugas y CPU con margen amplio; nunca fps.

**`pnpm equilibrio`** · S · el `balance.ts` actual, con bandas por número de jugadores y código de salida. Usar pocas partidas en `verify` y muchas a mano.

Los registros del servidor deben ser una línea JSON por suceso (sala, entrada, salida, error); hoy solo imprime el arranque.

## Invariantes que debe vigilar la máquina

| Invariante | Cómo | Estado hoy |
|---|---|---|
| `shared` sin DOM ni Node | `tsconfig` propio | Cumple; sin vigilar |
| `shared` solo se importa a sí mismo; cliente y servidor no se importan | `no-restricted-imports` | Cumple |
| Sin `Math.random`, `Date` ni `performance` en la simulación | `no-restricted-properties` y `globals` | 1 caso: semilla por defecto en `host.ts:15`. Pasarla desde fuera |
| Misma semilla e inputs, mismo resultado | Prueba que compara el hash de una partida de bots | Cumple: 21.096 snapshots idénticos en dos ejecuciones |
| Números de equilibrio solo en `config.ts` | Regla propia: prohibir `sec(<número>)`; después, `no-magic-numbers` | **No cumple:** 9 `sec()` y 69 números sueltos en `world.ts` (algunos legítimos) |
| Ida y vuelta del protocolo | Prueba con mundos aleatorios con semilla y todos los tipos en su máximo | Solo un caso |
| Snapshot < 1,4 kB | Prueba con el peor caso construido, no con bots | Solo con bots |
| Toda entidad tiene ficha, sprite, sonido y textos | `Record<Tipo, Ficha>` y `satisfies`: error de tipos | No existe |
| Tamaño de archivo | `max-lines` 500 tras formatear, con excepción temporal para `world.ts`, `view.ts` y `art.ts` | 3 lo superan |
| Descarga y atlas | `pnpm medir` | No existe |

`noUncheckedIndexedAccess` daría hoy ~230 errores (116 en `shared/src`) y no se puede activar solo para el código nuevo: no lo recomiendo ahora.

## Dejar como está

- **Pixi 8 y el bucle de render:** margen de sobra. No pasar a WebGPU, ParticleContainer ni otro motor.
- **Pool de partículas y tope de 420, sprites por id:** sin fugas.
- **Asignaciones por cuadro:** la limpieza automática no pasa de 1,1 ms; optimizarlas no compensa.
- **Interfaz en DOM con caché de valores:** barata y accesible. No hace falta React.
- **Pérdida de contexto WebGL:** Pixi lo recupera solo (comprobado). Mientras dura, la partida sigue: basta con un aviso.
- **Pestaña oculta:** en solitario pausa; online se resincroniza al volver, sin saltos ni teclas pegadas (12 s).
- **Pantallas de alta densidad, 1,25x y ultraancho:** píxeles enteros y nítidos.
- **Efectos sintetizados y arte generado al arrancar** mientras llega el definitivo.
- **Separación `Link` / `Game` / `View` y modo solo con el mismo host:** es lo que hace posibles las herramientas de arriba.
- **«Salir» recargando la página:** feo, pero sin fugas; cambiará con el sistema de pantallas.
