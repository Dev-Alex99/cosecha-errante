# Cosecha Errante: guía para agentes

Cooperativo de acción y granja para 1-4 jugadores en el navegador. Toda mecánica debe reforzar una de sus dos decisiones: **disparar el cultivo o dárselo a la bestia**, y **cosecharlo ya o dejar que madure de más**. El resto del diseño está en [docs/DISENO.md](docs/DISENO.md).

## Idioma

- **Inglés:** código, comentarios nuevos, identificadores, ramas y commits (Conventional Commits).
- **Español:** textos del juego, documentación, issues y PR.

## Paquetes

| Paquete | Contiene | Puede importar |
|---|---|---|
| `packages/shared` | Simulación, protocolo y `GameHost`; los números de equilibrio, en `config.ts` | Solo sus propios archivos: ni DOM, ni Node, ni reloj, ni azar sin semilla |
| `packages/server` | Salas, reconexión y reloj sobre WebSocket | `@ce/shared` y Node |
| `packages/client` | Pixi, interfaz en DOM, audio y entrada | `@ce/shared` y el navegador |

El servidor manda: el cliente envía inputs y dibuja lo que recibe. El modo solo usa el mismo `GameHost` dentro de la página, así que una mecánica se escribe una vez, en `shared`, con su prueba. Las pruebas van en `packages/<paquete>/test/` y se llaman `*.test.ts`.

## La puerta

```sh
pnpm install
pnpm verify
```

Un cambio está terminado cuando `pnpm verify` sale con código 0 en tu worktree. Tarda unos 10 s, se detiene en la primera fase que falla y deja la salida completa en `.verify/<fase>.log`. CI ejecuta lo mismo. `pnpm format` corrige el formato.

**Sin atajos:** cuando una regla, un tipo o una prueba se queje, arregla la causa. Si la regla te parece equivocada o el ticket no encaja con el código, dilo en el issue y espera respuesta; las reglas, los topes y las pruebas no se silencian ni se relajan para pasar. Una excepción acordada en el issue se escribe con su regla y su motivo: `// oxlint-disable-next-line <regla> -- <motivo>`.

Lo que la máquina no puede juzgar está en [CODING_STANDARDS.md](CODING_STANDARDS.md): léelo antes de escribir o revisar código.

## Mirar el juego

```sh
pnpm ver granja --pasos "usar:3 rafaga:12:50"     # animación: 12 fotogramas, uno cada 50 ms, en una imagen
pnpm ver noche-48 --pasos "mover:d:500 captura" --red 120,20
```

Juega un escenario en un navegador real, en un par de segundos, y deja capturas, `estado.json` y registros en `.verify/ver/<escenario>/`. `pnpm ver` sin argumentos lista escenarios, pasos y opciones. El mismo comando da la misma imagen: ejecútalo antes y después de tu cambio y compara.

La línea final de `pnpm ver` y `estado.json` dicen qué sonidos sonaron y en qué ms: toda animación o efecto nuevo tiene el suyo. Una `rafaga` puede seguir al enemigo o la parcela más cercana: `rafaga:12:50:enemigo`.

**Un cambio que se ve no está terminado hasta que has abierto sus capturas y las has mirado.** Que el comando diga `ok` solo significa que no hubo errores. Para una animación o un efecto, mira una `rafaga`, no una foto suelta.

Si falta la situación que necesitas, añádela a `packages/shared/src/scenarios.ts` con su prueba.

## Medir el equilibrio

```sh
pnpm equilibrio                       # 400 partidas de bots, unos 7 s; `verify` juega 40
pnpm equilibrio --hash baa53ca86eb3   # falla si alguna partida ya no es idéntica
```

- **Si cambias cómo se juega,** pon en el PR la tabla de antes y la de después. Falla cuando un resultado sale de su banda; las bandas están en `scripts/equilibrio/bands.ts` y hoy describen lo que daba el juego, no lo que debería dar.
- **Si solo reorganizas código,** copia el hash de antes y pásalo con `--hash` después: el mismo hash es la misma partida, bit a bit.

## Medir el rendimiento y la red

```sh
pnpm medir        # CPU, GPU, dibujo, basura, fugas, descarga y red, cada uno con su presupuesto; unos 3 s
pnpm medir red    # compara reglas para la cola de órdenes con la del juego
```

- `verify` ya ejecuta `medir --ci`, que no juzga la GPU. **Si añades arte, luces o efectos,** ejecuta también `pnpm medir` y pon en el PR los tiempos con la tarjeta gráfica que nombra: sin ella no dicen nada.
- Los presupuestos están en `scripts/medir/budgets.ts`. Si uno se queda corto, se discute en el issue.

## Demostrar que el juego no cambió

```sh
pnpm repetir --contra origin/main
```

Para un cambio de estructura. Graba partidas de bots con el código de `origin/main`, las repite con el de tu worktree y, tras cada tick, compara el estado y lo que el cliente lee del snapshot (sus bytes pueden cambiar). Termina con 0 si todo es idéntico; si no, dice el primer tick y los campos que difieren. Rebasa antes, para no comparar cambios ajenos.

`IGUAL` solo vale para lo que esas partidas juegan. Si añades una regla con un caso propio, apúntalo en `packages/shared/test/situations.ts`; si su prueba dice que las partidas ya no llegan a una situación, cambia o añade partidas en `games.ts`.

## Flujo

`main` es la única rama larga y siempre se puede jugar. Cada ticket lleva su rama, su worktree y su PR con `Closes #N`; se fusiona con CI en verde y revisión.

`pnpm dev` usa puertos propios de cada worktree: abre la dirección que imprime, no una fija.

## Límites de esta máquina

La comparten varios agentes y `/tmp` es memoria RAM.

- Vitest siempre con `--maxWorkers=2`, y una sola tarea pesada a la vez (pruebas, tipos, build).
- Worktrees, clones, `node_modules` y builds van en disco, bajo `~/.cache/claude-scratch/`. En `/tmp`, solo archivos pequeños.
- Los archivos sueltos (cuerpos de PR, capturas, registros) van en `.verify/` de tu worktree. Las carpetas temporales de la sesión se comparten entre agentes, y uno ya publicó el texto de otro.

## Material de fuera

- El repositorio es público: subir un archivo es redistribuirlo. Solo entra lo que su licencia permita redistribuir, con autor, origen y licencia registrados. Nada generado por IA de terceros ni de origen dudoso.
- Antes de la primera petición automática a un sitio, lee su `robots.txt` y sus condiciones. Si no las permite, apunta el enlace para que una persona lo baje.
- Ante un límite de peticiones (429), el script para. Ningún bucle reintenta sin tope.
