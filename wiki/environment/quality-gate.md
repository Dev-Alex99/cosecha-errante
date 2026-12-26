# La puerta de calidad y sus agujeros

- 2026-12-26: la primera versión de `pnpm verify` (PR #6) pasó su propia CI y sus pruebas. Un revisor independiente, con el encargo de colar infracciones en vez de leer el código, encontró tres huecos: `globalThis.Math.random()`, referencias de triple barra y pruebas de cliente sin comprobar tipos. Se cerraron en `6a74f55`.
- Aprendizaje: las herramientas de las que depende todo se revisan atacándolas.
- 2026-12-26: typescript-eslint 8.77 no cargaba con TypeScript 7.1; por eso se eligió oxlint.

Relacionado: [bases técnicas](../decisions/technical-foundations.md).
