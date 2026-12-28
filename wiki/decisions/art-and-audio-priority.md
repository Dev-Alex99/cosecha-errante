# Prioridad de arte y audio

- 2026-12-26: Alejandro pidió que, al terminar las bases, el trabajo se centre en arte (modelos, animaciones, efectos) y audio (efectos y ambiente profesionales). Su vara de medir: «absolutamente cualquier animación del juego debe estar pulida, así como tener un sonido profesional». Autorizó buscar assets externos.
- 2026-12-26: como el repositorio es público, subir un archivo es redistribuirlo. Un pack que permite uso comercial pero prohíbe redistribuir no puede estar en el repositorio.
- 2026-12-26: se prepararon tres estilos visuales y un primer juego de sonidos fuera del repositorio. Claude recomendó el estilo A, «Linterna y savia» (arte original, luz cálida contra noche azul). La elección quedó en manos de Alejandro.
- 2026-12-26: el juego de sonidos se validó con medidas, no de oído. Ningún agente puede oír, así que lo que gusta o cansa solo lo decide una persona.
- 2026-12-26: el agente de audio hizo unas pocas peticiones automáticas a sitios cuyo `robots.txt` las excluía, y un bucle insistió tras un límite de peticiones. No bajó audio de esos sitios. De ahí salió la sección «Material de fuera» de `AGENTS.md`.
- 2026-12-27: Alejandro, tras ver las maquetas, eligió el estilo A, «Linterna y savia», y aceptó la recomendación de audio: el juego de sonidos grabados. El estilo está descrito en la [guía de arte](../../docs/ARTE.md) y su paleta es código que `verify` comprueba (issue #67); los sonidos entran con el issue #66 y su carácter está en la [guía de sonido](../../docs/SONIDO.md). Falta su visto bueno dentro del juego.

Relacionado: [alcance](scope-and-workflow.md), [sistemas de arte y sonido](art-and-sound-systems.md).
