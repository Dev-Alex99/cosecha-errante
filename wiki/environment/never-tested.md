# Lo que nunca se probó

Recuento de lo que los PR #30 a #52 declararon sin probar, a 26 dic 2026. Cuando algo se pruebe, se anota debajo con su fecha y su resultado.

| Qué | Lo más cerca que se llegó |
|---|---|
| Personas jugando: si divierte, si se entienden el almacén lleno y las plantas sueltas, esquivar | Bots; el issue #21 las espera |
| Alguien escuchando el juego | Medidas sobre la mezcla (PR #48). Tampoco se oyeron los dos sonidos nuevos de `2b70b05` ni `beastFull`, de la bestia llena (issue #288) |
| Safari: imagen, sonido y pestaña oculta | Chrome y Firefox. El AAC, forzado en esos dos |
| Un móvil de verdad, iPhone y Android: táctil, calor, memoria, altavoz, y las barras y gestos del sistema | Un viaje jugado con toques simulados en Chrome, a 844x390 y 667x375, y el procesador cuatro veces más lento (issue #106, 1 ene 2027) |
| Suspender un portátil | Detener Chrome entero 85 s, y el reloj del servidor adelantado en la prueba (PR #34) |
| Personas con daltonismo | Simulación de tres tipos y un umbral de contraste tomado del informe de arte |
| La luz con WebGL 1, en pantallas de alta densidad o tras perder el contexto gráfico | El shader roto a propósito: se ve, más gris |
| Cambiar la ventana de monitor | Pasar una página de densidad 1 a 2 en Chrome |
| Los gestos de `2b70b05` en Firefox | Solo Chrome |
| Un alojamiento de verdad: su proxy, su HTTPS y un móvil desde otra red | La imagen detrás de Caddy, con un certificado propio y en la misma máquina (issue #60, 27 dic 2026) |
| Un mando de verdad, de cualquier marca: sus zonas muertas, su peso al apuntar, el gatillo a medias, por cable y por Bluetooth | Uno simulado en Chrome que juega una partida entera (issue #105, 1 ene 2027) |
| Firefox y Safari con un mando: si lo reconocen con la misma disposición, y si pulsar un botón deja sonar la página | Nada. Si no lo reconocen, el juego lo dice; si no suena, pide una tecla o un clic |
| El mando dormido a media partida, o dos personas con dos mandos en el mismo equipo | Desconexión y dos mandos simulados, de los que manda el último que se toca |

- 2026-12-26: `pnpm verify` abre solo Chrome. Las pruebas de sesión en Firefox se lanzan aparte con `NAVEGADOR=firefox`, y ahí estaba el fallo de la pestaña oculta (issue #41): ninguna ejecución de la puerta lo habría enseñado.

Relacionado: [la puerta de calidad y sus agujeros](quality-gate.md), [núcleo del juego](../decisions/core-loop-needs-scarcity.md).
