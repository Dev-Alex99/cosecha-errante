# El Hambre Blanca (issue #163)

Cómo es hoy está en [el diseño](../../docs/DISENO.md#el-hambre-blanca). Aquí, qué se midió y qué se descartó.

- 2026-12-31, **el hielo guarda, no destruye.** Lo helado ni crece ni despierta. Quemarlo o romperlo repetía la lava del Rescoldo; pararlo hace la pregunta del bioma, donde la planta ya sirve de almacén.
- **El aliento hiela un bancal, sean cuantos sean.** Se probó con más bancales cuanta más gente, y se dejó en uno.
- **Se corta con chile o calabaza, y no con cualquier golpe.** Si bastara una piedra, no habría nada que elegir: todos disparan siempre.
- **Al perder cada parte se le caen cultivos de dentro.** Sin eso, quien jugaba con la mitad de la granja helada se quedaba sin nada que disparar ni que dar.
- **El almacén helado se derrite solo,** uno cada siete segundos. Dando de comer se suelta antes, pero si la bestia estaba llena no había manera, y eso era dejar sin salida.
- **Los bots parecían perder contra ella, y perdían por estar mirándola.** `medio` manda a la mitad del equipo al corazón mientras algo lo muerde, y ella no se va de allí. En solitario era el único jugador, y no volvía a la granja en toda la pelea.
- **En solitario mataban las garrapatas, no ella:** le quitaban 60 de vida a la bestia, y ella, 11. Ocupar más sitio de la noche (`takes` de 0,8 a 0,95) no cambió nada, porque las que llegan cuando el caparazón queda limpio no salen de ahí. Desde que su frío se lleva también a los parásitos que tiene al lado, `medio` solo pasa del 25 al 52% con la misma vida.
- **La etapa se mide empezando en el hielo,** con entre dos tercios y toda la vida, y siempre la segunda y la tercera por separado: juntas escondían que en solitario la tercera era la más fácil. En la normal, 60-80 etapas de `medio`:

  | Jugadores | Segunda: superadas, mediana | Tercera: superadas, mediana |
  |---|---|---|
  | 1 | 83%, 110 s | 93%, 113 s |
  | 2 | 100%, 120 s | 83%, 149 s |
  | 3 | 100%, 87 s | 83%, 141 s |
  | 4 | 100%, 110 s | 93%, 141 s |

  En la alta, `adaptativa` supera entre el 71 y el 100% de cada una. Ignorarla no gana nunca.
- **Con más vida, solo se alarga.** En solitario, con 3 y 3,6 en vez de 2,3, la pelea duraba más y se ganaba entre 7 y 13 puntos menos.
- **`adaptativa`, sola, la tumba en un minuto en la normal** (63 y 66 s, y en equipo entre 61 y 99), menos del minuto y medio que se buscaba: alargarle la pelea a quien juega bien se la quitaba a quien juega regular.
- **La tercera etapa no necesita una regla suya.** Tuvo una (`late`), y sobra con la de todos los jefes (`LAST_NIGHT.later` y `angrier`). Pero esas cifras son para las peleas del Rescoldo, y la de ella duraba 157-170 s: con las dos cosas a la vez, `medio` en equipo pasaba del 100% en la segunda al 0-15% en la tercera. Quitando solo la vida o solo la prisa seguía entre el 13 y el 73%. Se acortó la pelea y se enfurece más despacio (`rages`, de 45 a 100 s).
- **Las plantas le ganaban solas,** como al Rescoldo: `noDispara` ganaba en la normal 8 de 11 peleas con tres. Con la misma solución, `wearOut`, 0 de 127 en las dos dificultades, y quien solo da de comer desde que aparece, 0 de 60.
- **Una calabaza le cortaba el aliento y el bancal se helaba igual.** `callOff` quitaba la escarcha de `w.projectiles` mientras `stepProjectiles` recorría la lista, que después volvía a poner la de antes. Con chile no pasaba, y la prueba llamaba a `hurtEnemy` y no lo veía: las de un golpe disparan ahora de verdad.
- **Al aspirar el almacén, la escarcha salía después,** y ya nadie podía cortarla. Ahora blanquea el suelo a la vez, y el mismo golpe corta las dos cosas.
- **Esconderse no compensa.** En la alta, `seEsconde` pasa el 13 y el 56% con dos y cuatro, y `parpadea`, el 50 y el 19%, cuando `adaptativa` pasa el 90 y el 85%.
- **De día, sobre la nieve, un cuerpo blanco no se lee.** Es un ciervo de noche y huesos, con la nieve solo en la crin. Lo que más brilla es el oro de detrás de las costillas, el último verano que se comió, que es su punto débil, y de ahí sale también su muerte: el sol crece, el cuerpo se deshiela y las astas se vuelven corteza y florecen.
- **La descarga inicial pagaba también los índices de los dibujos.** Desde entonces el de cada parte dice solo en qué cambia un fotograma respecto al anterior: 0,7 kB menos al empezar.

Relacionado: [el Rescoldo](the-ember-colossus.md), [la Reina del nido](the-nest-queen.md), [cada día, un bioma](a-biome-a-day.md).
