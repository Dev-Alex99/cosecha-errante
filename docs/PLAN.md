# Plan por capas

Del 28 de diciembre de 2026 al 21 de marzo de 2027. Cada capa se apoya en la anterior y termina en una **puerta**: si no se cumple, se corrige antes de seguir. El detalle vivo está en los [issues con etiqueta `capa`](https://github.com/Dev-Alex99/cosecha-errante/issues?q=label%3Acapa); aquí está el porqué y el orden.

## Mapa

| Capa | Qué deja resuelto | Fecha tope |
|---|---|---|
| [0 · Entorno](https://github.com/Dev-Alex99/cosecha-errante/issues/1) | Lo fácil es lo correcto para un agente | 3 ene |
| [1 · Motor fiable](https://github.com/Dev-Alex99/cosecha-errante/issues/8) | Nada tumba ni degrada una partida | 10 ene |
| [2 · Piezas](https://github.com/Dev-Alex99/cosecha-errante/issues/14) | Añadir contenido es añadir archivos | 10 ene |
| [3 · Núcleo](https://github.com/Dev-Alex99/cosecha-errante/issues/18) | Las dos decisiones del diseño importan de verdad | 17 ene |
| [4 · Arte y audio](https://github.com/Dev-Alex99/cosecha-errante/issues/36) | Todo lo que existe se ve, se mueve y suena acabado | 7 feb |
| 5 · Partida completa | Biomas que se votan, mejoras, jefe, tutorial, mando y táctil | 28 feb |
| 6 · Contenido | Más cultivos, parásitos y jefes, también propios de cada bioma | 10 mar |
| 7 · Lanzamiento | Equilibrio, opciones, carga y publicación | 21 mar |

La 2 empieza cuando se puedan repetir partidas (1.2). La 3 y la 4 pueden solaparse: una vive en `shared` y la otra en `client`.

**Consecuencia de adelantar el arte:** queda menos tiempo para contenido. Por eso, desde la capa 5, nada entra sin su animación y su sonido definitivos, y si el tiempo aprieta se recorta cantidad (de 10 cultivos a 8, de 3 jefes a 2), nunca acabado.

## Capa 2 · Piezas
Un cultivo, un enemigo o un efecto es un archivo con todo lo suyo, y olvidar una parte es un error de tipos.
- Contenido con identificadores explícitos y reservados; simulación dividida por sistemas; ficha visual y sonora por entidad.
- Estadísticas por jugador que cliente y servidor calculan igual, un único camino para las decisiones del equipo y un mensaje aparte para lo que cambia pocas veces.

**Puerta:** se añade un cultivo de prueba sin tocar archivos compartidos salvo el registro, y las partidas grabadas dan el mismo resultado que antes de reorganizar.

## Capa 3 · Núcleo
La [auditoría](auditorias/2026-12-26-nucleo-del-juego.md) mostró que hoy casi cualquier estrategia gana el 100% y que el equipo termina con miles de puntos de comida sin usar.
- Escasez: granero común pequeño, más hambre, honda débil, menos parcelas y plantas despiertas que van al corazón si nadie las atiende.
- Dificultad según jugadores activos. Contenido para el día en grupo, que sigue vacío incluso con las reglas nuevas.
- Alarmas permanentes: ninguna estrategia fija supera a la que se adapta, e ignorar la granja pierde.

**Puerta (personas):** 2 de 3 grupos piden otra partida sin que se lo propongan y cada grupo recuerda al menos una decisión difícil.

## Capa 4 · Arte y audio
Encargo del propietario: *absolutamente cualquier animación pulida y con sonido profesional*. La dirección visual y sonora la elige él sobre propuestas reales.
1. **Sistemas:** clips con fotogramas, anticipación e impacto; luz que no queme los combates; motor de audio con buses, variaciones, prioridad y posición.
2. **Personaje:** andar, esquivar, disparar, lanzar, plantar, regar, cosechar, alimentar, herido, caído, levantarse.
3. **Plantas:** crecer, madurar, inquietarse, despertar y pelear, para cada cultivo.
4. **Parásitos:** aparecer, moverse, avisar, atacar, sufrir y morir, para cada uno.
5. **Bestia y mundo:** paso con peso, respiración, hambre, dolor; día y noche; ambiente vivo.
6. **Efectos e interfaz:** impactos, explosiones, fuego, recogida, daño, menús y transiciones.
7. **Mezcla:** volumen, prioridades y música que sigue a la partida.

**Puerta:** una tabla automática cruza cada suceso del juego con su animación y su sonido y no queda ningún hueco; el propietario aprueba una partida completa vista y oída.

## Capas 5 a 7
Se detallan al cerrar la 4, con lo aprendido. Alcance en [DISENO.md](DISENO.md). Antes de tener 10 cultivos, los tres actuales deben tener un uso claro. Contenido congelado el 10 de marzo.

## Cómo trabaja un agente
1. Toma un issue `ready-for-agent` sin bloqueos y lee solo lo que enlaza.
2. Trabaja en su worktree y su rama; escribe primero la prueba que falla.
3. Comprueba con las herramientas, no con la vista del código:

| Si cambia… | Evidencia obligatoria en el PR |
|---|---|
| Cualquier cosa | `pnpm verify` en verde |
| Código de `packages/*/src` | `pnpm romper`: cada superviviente, con su prueba nueva o el motivo de que dé igual |
| Estructura, sin cambiar el juego | `pnpm repetir --contra origin/main` responde `IGUAL` |
| Reglas o números | `pnpm equilibrio --contra origin/main` |
| Algo que se ve | Tira de `pnpm ver`, mirada y descrita, y qué escenarios cambian según `pnpm ver todos --contra origin/main` |
| Código que dibuja, sin cambiar lo que se ve | `pnpm ver todos --contra origin/main` responde `IGUAL` |
| Algo que suena | Suceso y sonido en `estado.json`, y medidas de volumen |
| Render, red o assets | `pnpm medir` dentro de presupuesto |

4. Abre un PR. Otro agente lo ataca antes de fusionar si toca red, simulación o herramientas.
5. Si el issue está equivocado, lo comenta y para. No hay atajos.

**Solo decide el propietario:** estilo visual, sonido y música, reglas que cambian la identidad del juego, dinero, cuentas y publicación.
**Solo responden las personas:** si es divertido y si se entiende.

## Riesgos

| Riesgo | Respuesta |
|---|---|
| Las reglas nuevas gustan a los bots y no a la gente | Primeras pruebas con noches al 75%, y los números en datos |
| El arte se alarga | Se termina una entidad completa antes de empezar otra |
| Licencias en un repositorio público | Solo archivos que se puedan redistribuir, con su origen registrado |
| Los agentes no oyen | Miden, y el propietario escucha en una página de audición |
| Nadie prueba el juego | Reservar los grupos de la capa 3 desde ya |
