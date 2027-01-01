# Lo que nunca se probó

Recuento de lo que los PR #30 a #52 declararon sin probar, a 26 dic 2026. Cuando algo se pruebe, se anota debajo con su fecha y su resultado.

| Qué | Lo más cerca que se llegó |
|---|---|
| Personas jugando: si divierte, si se entienden el almacén lleno y las plantas sueltas, esquivar | Bots; el issue #21 las espera |
| Alguien escuchando el juego | Medidas sobre la mezcla (PR #48). Tampoco se oyeron los dos sonidos nuevos de `2b70b05` ni `beastFull`, de la bestia llena (issue #288) |
| Safari: imagen, sonido y pestaña oculta | Chrome y Firefox. El AAC, forzado en esos dos |
| Un móvil de verdad: táctil, memoria del sonido, altavoz | Toques simulados en Chrome y ventanas pequeñas |
| Suspender un portátil | Detener Chrome entero 85 s, y el reloj del servidor adelantado en la prueba (PR #34) |
| Personas con daltonismo | Simulación de tres tipos y un umbral de contraste tomado del informe de arte |
| La luz con WebGL 1, en pantallas de alta densidad o tras perder el contexto gráfico | El shader roto a propósito: se ve, más gris |
| Cambiar la ventana de monitor | Pasar una página de densidad 1 a 2 en Chrome |
| Los gestos de `2b70b05` en Firefox | Solo Chrome |
| Un alojamiento de verdad: su proxy, su HTTPS y un móvil desde otra red | La imagen detrás de Caddy, con un certificado propio y en la misma máquina (issue #60, 27 dic 2026) |

- 2026-12-26: `pnpm verify` abre solo Chrome. Las pruebas de sesión en Firefox se lanzan aparte con `NAVEGADOR=firefox`, y ahí estaba el fallo de la pestaña oculta (issue #41): ninguna ejecución de la puerta lo habría enseñado.

Relacionado: [la puerta de calidad y sus agujeros](quality-gate.md), [núcleo del juego](../decisions/core-loop-needs-scarcity.md).
