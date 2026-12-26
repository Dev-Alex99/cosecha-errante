# Criterios de revisión

Aquí solo está lo que exige juicio. Lo mecánico vive en `.oxlintrc.json` y en los `tsconfig`; si un criterio de esta lista se puede comprobar con una regla, conviértelo en regla y bórralo de aquí.

## Diseño del juego

- ¿El cambio refuerza una de las dos decisiones del juego? Si no, no entra, aunque funcione.
- ¿Se entiende mirando? El jugador ve venir el daño y nota con imagen o sonido el efecto de cada acción.
- Un cambio de equilibrio llega con la tabla de `pnpm equilibrio` de antes y de después. Mover una banda es una decisión de diseño: se explica en el PR.

## Simulación

- Los números que alguien querría ajustar jugando van en `config.ts`, con nombre y unidad (ticks salvo que se indique). Un `0`, un `2 *` geométrico o un índice pueden quedarse donde están.
- La misma semilla con los mismos inputs da la misma partida. Vigila lo que el lint no ve: orden de iteración que dependa de quién se conectó antes, o estado guardado fuera de `World`.
- Lo que el jugador nota al instante (moverse, esquivar) se predice en el cliente con la misma función que usa el servidor. Una segunda versión «parecida» es un error.

## Red

- El servidor trata cada mensaje como hostil: valida forma, rango y frecuencia antes de usarlo.
- Un campo nuevo en el snapshot se justifica por jugador y por envío. Si el cliente puede deducirlo, no viaja.
- Al tocar el protocolo, comprueba el valor máximo de cada campo, no solo el caso normal, y sube `PROTOCOL_VERSION`.

## Código

- Un módulo se divide por responsabilidad, no para cumplir el tope de líneas. Si solo se mueven líneas a `utils.ts`, el problema sigue ahí.
- Una abstracción nueva necesita dos usos reales hoy.
- Una dependencia nueva necesita un motivo en el PR y su coste en la descarga si llega al cliente.
- Un `!` o un `as` es una afirmación tuya: debe ser evidente en las líneas cercanas por qué es cierta. En datos que vienen de fuera, valida.
- Los comentarios explican por qué, o avisan de una trampa. Lo que hace el código se lee en el código.

## Pruebas

- Una prueba describe una regla del juego o del protocolo, y falla si esa regla se rompe. Compruébalo rompiéndola.
- Prueba a través de `World`, `GameHost` o `RoomManager`; así sobrevive a un cambio interno.
- Un fallo corregido deja una prueba que lo reproduce.

## Textos

- Español claro y corto, en segunda persona. Un error dice qué pasó y qué puede hacer el jugador.
