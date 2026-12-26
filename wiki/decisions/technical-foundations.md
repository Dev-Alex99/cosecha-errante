# Bases técnicas

- 2026-12-26: Claude propuso Phaser y Colyseus y luego los descartó por PixiJS y un protocolo binario propio: la simulación compartida hace innecesario un motor completo y 4 jugadores no justifican una librería de red.
- 2026-12-26 (`d32b699`): la [auditoría de simulación y red](../../docs/auditorias/2026-12-26-simulacion-y-red.md) confirmó servidor autoritativo, predicción por input, snapshot completo y WebSocket. Rebatió dos cosas: identificar contenido por posición numérica (un cultivo añadido solo como datos pasó tipos y pruebas y rompió la partida) y el presupuesto de 1,4 kB por snapshot, para el que propuso p95 < 2,5 kB.
- 2026-12-26 (`d32b699`): la [auditoría de cliente](../../docs/auditorias/2026-12-26-cliente-y-entorno.md) midió CPU por cuadro p95 de 2,0 ms con 48 enemigos en una Intel integrada y recomendó no cambiar de motor.

Relacionado: [puerta de calidad](../environment/quality-gate.md).
