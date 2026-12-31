# El código llega por partes

Issue #171. Quedaba 1 kB libre de los 200 y faltaban los jefes, el pueblo y las escenas.

- 2026-12-30: lo que bajaba el navegador al abrir el menú, con brotli y cabeceras:

  | | kB |
  |---|---|
  | Antes | 198,8 |
  | Sin lo que Pixi trae y aquí nadie ejecutaba (WebGPU, lienzo, sus propias hojas) | 187,6 |
  | Además, con cinco partes fuera, tal como cortaba el empaquetador | 175,2 |
  | Lo mismo, con todo el inicio en un solo archivo | 158,3 |

  Las partes sumaban 29,7: sonido 13,1, biomas 10,4, letras 2,4, plantas que despiertan 2,4 y paso 1,4. Quien abría el menú y no jugaba bajaba 188 en total.
- 2026-12-30: con las mejoras del caparazón ya en `main`, el inicio volvió a 161. Bajó a 158 al quitar también de Pixi los vídeos y los nombres de color de CSS. Sacar lo que se construye en el caparazón solo ahorraba 0,5.
- Se decidió que todas llegaran nada más verse el menú, y no al empezar a jugar. Esperar solo ahorraba 14 kB a quien se iba sin jugar, y a cambio una versión publicada con el menú abierto dejaba sin ellas a quien se quedaba: el servidor no guarda los archivos de la anterior.
- Se descargan antes de importarlas. Un `import()` no se puede cortar, no dice que el archivo ya no existe y, en algunos navegadores, recuerda para siempre que falló.
- Con todo el inicio en un archivo, el menú no salía nunca: `main.ts` esperaba a Pixi, y Pixi importaba del archivo que estaba esperando. Por eso `main.ts` va en el suyo.
- 2026-12-30, con la Reina (#101): entera en el inicio, daba 163 de 160. Quedó en 159,5 así:
  - En la parte `boss` (2,2), lo que solo tiene un jefe: sonidos, barra de vida, pasos y adónde mira la cámara al caer.
  - Las siluetas de lo que aún no ha llegado (`outlines.json`) guardan de cada fila cuánto cambia respecto a la anterior: 0,2 menos.
  - Fuera del inicio, lo que solo usa una parte: las piedras y la puerta del paso, y dónde van las señales de lo que despierta. También lo construido en el caparazón, 0,55, que llega con los biomas.
  - Un módulo que usan dos partes acaba en un tercer archivo, que se descarga aparte y no pertenece a ninguna. Lo compartido se queda en el inicio o se repite.
- Lo que rodea a una planta que despierta tuvo un contenedor propio, y sus ondas pasaron por debajo del aro de quien juega: 4 puntos en un cuadro. Solo lo vio `pnpm ver --contra`.
