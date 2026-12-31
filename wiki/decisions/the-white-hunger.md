# El Hambre Blanca (issue #163)

Cómo es hoy está en [el diseño](../../docs/DISENO.md#el-hambre-blanca). Aquí, qué se midió y qué se descartó.

- 2026-12-31, **el hielo guarda, no destruye.** Lo helado ni crece ni despierta. Quemarlo o romperlo repetía la lava del Rescoldo; pararlo hace la pregunta del bioma, donde la planta ya sirve de almacén.
- **El aliento hiela un bancal, sean cuantos sean.** Se probó con más bancales cuanta más gente, y se dejó en uno.
- **Se corta con chile o calabaza, y no con cualquier golpe.** Si bastara una piedra, no habría nada que elegir: todos disparan siempre.
- **Al perder cada parte se le caen cultivos de dentro.** Sin eso, quien jugaba con la mitad de la granja helada se quedaba sin nada que disparar ni que dar.
- **El almacén helado se derrite solo,** uno cada siete segundos. Dando de comer se suelta antes, pero si la bestia estaba llena no había manera, y eso era dejar sin salida.
- **Los bots parecían perder contra ella, y perdían por estar mirándola.** `medio` manda a la mitad del equipo al corazón mientras algo lo muerde, y ella no se va de allí. En solitario era el único jugador, y no volvía a la granja en toda la pelea.
- **En solitario mataban las garrapatas, no ella:** le quitaban 60 de vida a la bestia, y ella, 11. Ocupar más sitio de la noche (`takes` de 0,8 a 0,95) no cambió nada, porque las que llegan cuando el caparazón queda limpio no salen de ahí. Desde que su frío se lleva también a los parásitos que tiene al lado, `medio` solo pasa del 25 al 52% con la misma vida.
- **La etapa se mide empezando en el hielo,** con entre dos tercios y toda la vida, y dos tandas de 60 partidas. En la normal, `medio` la pasa entre el 73 y el 90% en equipo, y `adaptativa`, el 98% o más. En la alta, con una vida casi igual, `adaptativa` pasó entre el 74 y el 94%. Ignorarla no gana nunca.
- **Solo, `medio` se queda corto:** la pasa entre el 18 y el 43%, según la tanda. Sin ningún jefe pasaría el 53%, porque un tercio largo cae en las noches de antes. De quienes llegan a pelear con ella, ganan dos de cada tres.
- **La vida crece menos en la última etapa** (`late`): lo que crecen las noches de esa etapa es más que lo que dan las mejoras, y la misma pelea se alargaba según cuándo tocara el hielo.
- **`seEsconde` con dos personas la pasa el 20%, y `parpadea`, el 57%:** esconderse no compensa.

Relacionado: [el Rescoldo](the-ember-colossus.md), [la Reina del nido](the-nest-queen.md), [cada día, un bioma](a-biome-a-day.md).
