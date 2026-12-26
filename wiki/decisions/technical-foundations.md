# Bases técnicas

- 2026-12-26: Claude propuso Phaser y Colyseus y luego los descartó por PixiJS y un protocolo binario propio: la simulación compartida hace innecesario un motor completo y 4 jugadores no justifican una librería de red.
- 2026-12-26 (`d32b699`): la [auditoría de simulación y red](../../docs/auditorias/2026-12-26-simulacion-y-red.md) confirmó servidor autoritativo, predicción por input, snapshot completo y WebSocket. Rebatió dos cosas: identificar contenido por posición numérica (un cultivo añadido solo como datos pasó tipos y pruebas y rompió la partida) y el presupuesto de 1,4 kB por snapshot, para el que propuso p95 < 2,5 kB.
- 2026-12-26 (`d32b699`): la [auditoría de cliente](../../docs/auditorias/2026-12-26-cliente-y-entorno.md) midió CPU por cuadro p95 de 2,0 ms con 48 enemigos en una Intel integrada y recomendó no cambiar de motor.
- 2026-12-26 (`ba63a27`): se cerró la capa 1. El servidor cayó tres veces en revisión por variantes del mismo fallo (clientes que no leen). Lo que lo cerró fue dejar una sola vía de escritura con tope, y una regla de lint que impide usar otra.
- 2026-12-26: al desconectarse, un jugador queda ausente a los 3 s y no recibe daño; si no queda nadie, la partida se para. Se aceptó que ocultar la pestaña sirva para esquivar daño; se revisará si en las pruebas con personas se abusa.
- 2026-12-26: por defecto solo se aceptan conexiones de páginas servidas por el mismo servidor. Publicar el cliente en otro dominio exige `ALLOWED_ORIGINS`.
- 2026-12-26 (`3629af2`): supera al hallazgo de identificar contenido por posición. Cada id quedó explícito y reservado: [contenido por piezas](content-as-pieces.md).
- 2026-12-26: supera a «se revisará si en las pruebas con personas se abusa». Los bots ya enseñaron que ocultar la pestaña de noche conviene con 2 jugadores: [esconderse gana](core-loop-needs-scarcity.md#esconderse-gana).
- 2026-12-26 (`4408ce4`, PR #50): una pestaña oculta dejó de enviar órdenes en cualquier navegador. Antes, los fotogramas sueltos de Firefox despertaban al jugador 3 s cada vez.
- 2026-12-26 (`a7fc139`): el cliente guardaba 3 s de órdenes sin confirmar, justo lo que tarda en darse por perdida la conexión, sin contar el viaje. Tras un silencio de casi 3 s con 400 ms de ida y vuelta, el personaje saltaba atrás. Pasó a guardar 5 s.

Relacionado: [puerta de calidad](../environment/quality-gate.md).
