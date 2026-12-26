# La puerta de calidad y sus agujeros

- 2026-12-26: la primera versión de `pnpm verify` (PR #6) pasó su propia CI y sus pruebas. Un revisor independiente, con el encargo de colar infracciones en vez de leer el código, encontró tres huecos: `globalThis.Math.random()`, referencias de triple barra y pruebas de cliente sin comprobar tipos. Se cerraron en `6a74f55`.
- Aprendizaje: las herramientas de las que depende todo se revisan atacándolas.
- 2026-12-26: typescript-eslint 8.77 no cargaba con TypeScript 7.1; por eso se eligió oxlint.

- 2026-12-26: el revisor del PR #12 tumbó el servidor con un cliente que nunca lee las respuestas, un caso que ni la auditoría ni el constructor habían visto. Confirma la regla: red, simulación y herramientas pasan por un revisor que ataca.
- 2026-12-26: el revisor del PR #23 borró tres reglas del juego y `pnpm repetir` siguió diciendo «IGUAL»: detectaba 46 de 71 cambios pequeños porque las partidas grabadas nunca llegaban a ciertas situaciones. El mismo día, 13 de 26 cambios de números no movían la tabla de `pnpm equilibrio` (issue #27).
- Aprendizaje: una herramienta que da permiso se prueba rompiendo a propósito lo que vigila y contando cuántas roturas ve. Que sus propias pruebas pasen no dice nada.
- 2026-12-26: `pnpm equilibrio --contra` compara unas 1300 cifras. Con las mismas reglas y otras semillas, un margen del 95% daba 45 «cambios» por informe; el margen que usa, uno en 30 informes (issue #27).

Relacionado: [bases técnicas](../decisions/technical-foundations.md).
