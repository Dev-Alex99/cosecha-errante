# Cosecha Errante

Cooperativo de acción y granja para 1 a 4 jugadores, en el navegador. Cultivas sobre el lomo de una bestia gigante; tus cultivos son munición y también su comida, y lo que no cosechas a tiempo despierta y te ataca.

- Diseño: [docs/DISENO.md](docs/DISENO.md)
- La historia, y cómo se cuenta: [docs/HISTORIA.md](docs/HISTORIA.md)
- Guía de arte: [docs/ARTE.md](docs/ARTE.md)
- Guía de sonido: [docs/SONIDO.md](docs/SONIDO.md)
- Plan de 12 semanas: [docs/PLAN.md](docs/PLAN.md)
- Para trabajar en el código: [AGENTS.md](AGENTS.md)

## Empezar

Requiere Node 22.18 o superior y pnpm 11 (`corepack enable` lo activa con la versión fijada en `package.json`). `pnpm verify` y `pnpm ver` usan el Chrome instalado; si no está en `/usr/bin/google-chrome-stable`, di dónde con `CHROME_BIN`.

```sh
pnpm install
pnpm dev         # al arrancar imprime la dirección del juego
```

Cada worktree usa sus propios puertos, derivados de su ruta, así que varios `pnpm dev` pueden correr a la vez. `DEV_PORT=5173 pnpm dev` los fija a mano (juego en el 5173, servidor de partidas en el 5174). Si están ocupados, no arranca. `pnpm dev --host` abre el juego a la red local.

| Comando | Qué hace |
|---|---|
| `pnpm verify` | La puerta de calidad: tipos, formato, lint, pruebas, equilibrio, build, una partida en el navegador y presupuestos de rendimiento. Registro de cada fase en `.verify/` |
| `pnpm ver <escenario>` | Juega una situación en un navegador real y deja capturas, estado y registros en `.verify/ver/`. Sin argumentos explica sus opciones |
| `pnpm ver <escenarios> --contra <commit>` | Juega lo mismo con el código de ese commit y con el tuyo, compara cada cuadro y enseña el primero distinto |
| `pnpm sonidos` | Qué suena con cada cosa que pasa y qué falta. `pnpm sonidos medir` mide cada sonido y la mezcla; `pnpm sonidos avisos`, si se distinguen en una pelea |
| `pnpm medir` | Rendimiento, fugas, descarga y red en el peor caso, con el presupuesto al lado: falla si algo se pasa. `pnpm medir <escenario>` dice qué funciones dejan la basura; `pnpm medir biomas`, lo que cuesta cada bioma y el paso de uno a otro; `pnpm medir red` compara reglas de red |
| `pnpm repetir --contra <commit>` | Graba partidas de bots con el código de ese commit, las repite con el tuyo y dice el primer tick y los campos en que difieren el estado o el snapshot |
| `pnpm repetir <archivo>` | Repite una partida guardada y muestra el hash de su estado, o el error que lanzó |
| `pnpm romper` | Rompe en una copia las líneas que añade tu rama, de una en una, y lista lo que ninguna prueba nota. `pnpm romper --ayuda` explica sus opciones |
| `pnpm format` | Corrige el formato |
| `pnpm test` | Solo las pruebas |
| `pnpm build && pnpm start` | Producción: un solo proceso sirve el juego y las partidas. Ver [Publicar](#publicar) |
| `pnpm imagen` | Construye la imagen de contenedor y la prueba como la usaría un alojamiento: detrás de un proxy con HTTPS, con un navegador que juega, visitas que se inventan su dirección y las señales que la detienen. Necesita Docker |
| `pnpm equilibrio` | Partidas de bots con 1, 2, 3 y 4 jugadores: qué estrategias ganan, qué usan y, con `--contra <commit>`, qué cambió |

El servidor escribe una línea JSON por suceso: `start`, `room-created`, `join`, `leave`, `warning`, `error`, `drain` y `stop` ([log.ts](packages/server/src/log.ts)). No guarda direcciones ni nombres. Con `PORT=0` el sistema elige un puerto libre y la línea `start` dice cuál:

```json
{"time":"2026-12-26T16:00:00.000Z","event":"start","port":41233}
```

Si una sala falla, el servidor guarda su partida en `recordings/` (`RECORDINGS_DIR` la cambia; conserva las 50 últimas) y la línea `error` dice en qué archivo. Contiene la semilla, lo que hizo cada asiento y el commit (`CODE_VERSION` si se despliega sin git), sin nombres ni códigos de sala. `pnpm repetir <archivo>` reproduce el fallo. Las grabaciones sirven para comparar versiones, no como referencia permanente: cada cambio de reglas las deja atrás.

## Publicar

Un solo proceso sirve la página y las partidas. `Dockerfile` hace su imagen, sin nada propio de un alojamiento:

```sh
docker build -t cosecha-errante --build-arg CODE_VERSION=$(git rev-parse HEAD) .
docker run -p 127.0.0.1:8787:8787 cosecha-errante
```

Sin contenedor, `pnpm build && pnpm start`. Las variables, los límites y lo que debe garantizar el alojamiento están en [docs/PUBLICAR.md](docs/PUBLICAR.md).

## Controles

WASD mover · clic honda · clic derecho usar cultivo · 1 2 3 o rueda elegir · E plantar, regar, cosechar, alimentar · Espacio esquivar · M silencio · V volumen · Escape pausa y salir

Con mando: palanca izquierda mover · palanca derecha apuntar · gatillo derecho honda · gatillo izquierdo usar cultivo · botón superior derecho o cruceta elegir · botón de abajo plantar, regar, cosechar, alimentar · botón superior izquierdo o botón de la derecha esquivar · botón de arriba mejoras · botón de la izquierda listos · Start pausa y salir

## Arquitectura

```
packages/shared   Simulación y protocolo. Sin DOM ni red. Cada cultivo y cada enemigo, en su archivo de content/
packages/server   Salas, reconexión y reloj sobre WebSocket
packages/client   Pixi (render), DOM (interfaz), Web Audio (sonido sintetizado)
```

- **El servidor manda.** El cliente solo envía inputs (12 bytes) y recibe el estado completo en binario, 15 veces por segundo.
- **Tu personaje se predice** con la misma función `stepMover` que usa el servidor; lo demás se interpola.
- **En solitario no hay servidor:** `GameHost` corre dentro de la página.
- **El arte se dibuja al arrancar** (`art/`): los dibujos vienen en partes, y el juego empieza con la primera.

Reglas para que siga sano: una mecánica nueva va en `shared` con su prueba; un cultivo o un enemigo, en su archivo de `content/` con sus números y en su ficha de `entities/` con su aspecto y sus sonidos; y los archivos que superan el tope de tamaño se dividen, no crecen.
