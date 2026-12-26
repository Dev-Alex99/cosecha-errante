# Núcleo del juego sin decisiones reales

- 2026-12-26 (`d32b699`): la [auditoría del núcleo](../../docs/auditorias/2026-12-26-nucleo-del-juego.md) simuló 18 estrategias. Casi todas las que alimentaban a la bestia y disparaban cultivos ganaron el 100%; con 3-4 jugadores se ganó el 97-100% ignorando la granja. Las dos decisiones centrales del diseño no cambiaban el resultado.
- 2026-12-26: Claude decidió adoptar la propuesta de escasez para las primeras pruebas con personas, con noches al 75%, y no añadir cultivos hasta que los tres existentes tuvieran un uso claro (issue #19). Alejandro había autorizado avanzar sin consultar; la confirmación depende de las pruebas con personas (issue #21).
- 2026-12-26: quedaron sin resolver el día vacío con 4 jugadores (issue #20) y que disparar siempre siga siendo casi lo mejor.
- Aprendizaje: el bot inicial ganaba el 88% en solitario y eso pareció «exigente». Medía su torpeza. El equilibrio se juzga comparando estrategias, no con un solo bot.
- 2026-12-26 (`571dcc4`, PR #29): quince estrategias escritas de nuevo confirmaron la auditoría: cosechar madura, inquieta o despierta ganaba el 100% con 1 a 4 jugadores, igual que adaptarse. Ignorar la granja ganaba el 78, 95 y 100% con 2, 3 y 4.
- 2026-12-26: los bots no notaron que esquivar tardase el doble en recargarse. Los números de esquivar quedaron para las pruebas con personas.

Relacionado: [alcance](scope-and-workflow.md), [bases técnicas](technical-foundations.md).
