# Quién dice si la normal está bien (issues #140 y #287)

Parecía que en la normal jugar solo costaba mucho más que jugar con dos. Eran los dos bots de referencia. Los objetivos de ahora están en `scripts/equilibrio/targets.ts`; aquí, por qué cambiaron sin que cambiara el juego. Todo son bots, del 31 de diciembre de 2026.

- **`medio` daba de comer de una en una.** Cruzaba el caparazón, daba una unidad y se iba en cuanto la comida pasaba de 70. Solo, se le iba el día en viajes; en equipo apenas se notaba, porque come uno y los demás siguen en la granja. Ahora da hasta 90 o hasta vaciar el almacén.
- **Los de `aLoMismo` miraban la granja a la vez,** cada segundo y medio exacto, y decidían siempre con el mismo desfase entre ellos y con las plantas. Con que cada mirada varíe un 2%, un equipo de dos pasa de ganar el 6% al 14%. Ahora varía un tercio. La cifra depende de cuánto varíe (23% con un tercio, 29% con la mitad); la que no representaba a nadie era la de no variar nada.
- **De ahí venían los saltos de 30 puntos** por mover un número un 0,5% ([#110](content-beast.md)). Con los dos corregidos, mover el ritmo de las plantas de −6 a +6% deja a `aLoMismo` solo entre el 84 y el 89% en la primera etapa, y a `medio`, entre el 86 y el 94% del viaje.

Viajes ganados en la normal, en %, con las mismas reglas:

| | 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| `medio`, antes | 41 | 93 | 74 | 83 |
| `medio`, corregido | 92 | 98 | 92 | 96 |
| `aLoMismo`, antes | – | 9 | 9 | 8 |
| `aLoMismo`, corregido | 66 | 28 | 32 | 25 |

- **No se endureció el juego.** Bajar a `medio` al 55-75% hundía antes a quien empieza: con la última Reina un 15% más dura, `medio` gana 81 92 73 68 y `aLoMismo`, 65 19 15 6. El propietario acababa de jugarla acompañado: «correcta, casi que fácil». Quien quiera más tiene la alta.
- **Ahora lo dice `aLoMismo`,** de quien se espera que gane del 50 al 80% solo y del 20 al 45% en equipo. También es quien compara si importa a qué tierra se va primero: `medio` gana casi siempre, y ahí ya no se vería nada.
- **No irse de la boca sí hunde:** si `medio` sigue dando hasta vaciar el almacén, gana el 62, 47 y 22% con 1, 2 y 4. Pierde más de la mitad de la comida y le falta para disparar. El juego no lo cuenta bien (#288).
- **Lo que se ajustó mirando al `medio` de antes** no se ha vuelto a ajustar: la ayuda de la bestia contenta, las noches de cada etapa y los jefes en solitario.

Relacionado: [tres etapas](three-stretches.md), [más huertos cuanta más gente](beds-by-team.md), [una bestia contenta ayuda, pero poco](content-beast.md).
