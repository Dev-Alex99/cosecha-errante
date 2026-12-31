# Criterios de revisión

Aquí solo está lo que exige juicio. Lo mecánico vive en `.oxlintrc.json` y en los `tsconfig`; si un criterio de esta lista se puede comprobar con una regla, conviértelo en regla y bórralo de aquí.

## Diseño del juego

- ¿El cambio refuerza una de las dos decisiones del juego? Si no, no entra, aunque funcione.
- ¿Se entiende mirando? El jugador ve venir el daño y nota con imagen o sonido el efecto de cada acción.
- Un cambio de equilibrio llega con lo que dice `pnpm equilibrio --contra origin/main`. Mover una banda es una decisión de diseño: se explica en el PR.

## Simulación

- Los números que alguien querría ajustar jugando llevan nombre y unidad (ticks salvo que se indique). Los de un cultivo o un enemigo van en su archivo; los demás, en `config.ts`. Un `0`, un `2 *` geométrico o un índice pueden quedarse donde están.
- La misma semilla con los mismos inputs da la misma partida. Vigila lo que el lint no ve: orden de iteración que dependa de quién se conectó antes, o estado guardado fuera de `World`.
- Lo que solo hace un cultivo o un enemigo está en su archivo. Un `if` sobre un tipo concreto en `systems/`, o una comparación por el orden de los ids, es una pieza que falta en `defs.ts`: para distinguir familias está `family`. En el cliente vale lo mismo para `render/` y `sound/`: lo que falta va en `card.ts`.
- Lo que el jugador nota al instante (moverse, esquivar) se predice en el cliente con la misma función que usa el servidor. Una segunda versión «parecida» es un error.

## Red

- El servidor trata cada mensaje como hostil: valida forma, rango y frecuencia antes de usarlo.
- Un campo nuevo en el snapshot se justifica por jugador y por envío. Si el cliente puede deducirlo, no viaja; si cambia pocas veces, va en `RunState`.
- En el snapshot cada campo ocupa solo los bits que necesita (`encode.ts` lo escribe y `snapshot.ts` lo lee). Lo que no cabe se queda en el borde del suyo y la partida sigue: solo lo notan las pruebas que miran `clippedNumbers`. Da sitio al valor máximo y, si recortar es a propósito, hazlo antes de escribir.
- Al tocar el protocolo, comprueba el valor máximo de cada campo, no solo el caso normal, y sube `FORMAT` en `protocol.ts`: `format.test.ts` falla si lo olvidas. Un id o un estado nuevos no lo necesitan: la versión que se compara al entrar ya incluye los ids y los estados de cada enemigo.

## Código

- Un módulo se divide por responsabilidad, no para cumplir el tope de líneas. Si solo se mueven líneas a `utils.ts`, el problema sigue ahí.
- Una abstracción nueva necesita dos usos reales hoy.
- Una dependencia nueva necesita un motivo en el PR y su coste en la descarga si llega al cliente.
- Un `!` o un `as` es una afirmación tuya: debe ser evidente en las líneas cercanas por qué es cierta. En datos que vienen de fuera, valida.
- Los comentarios explican por qué, o avisan de una trampa. Lo que hace el código se lee en el código.

## Pruebas

- Una prueba describe una regla del juego o del protocolo, y falla si esa regla se rompe. `pnpm romper` lo comprueba con las líneas que añades.
- Prueba a través de `World`, `GameHost` o `RoomManager`; así sobrevive a un cambio interno.
- Un fallo corregido deja una prueba que lo reproduce.

## Textos

- Español claro y corto, en segunda persona. Un error dice qué pasó y qué puede hacer el jugador.
