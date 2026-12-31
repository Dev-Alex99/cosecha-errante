# El Rescoldo (issue #162)

Cómo es hoy está en [el diseño](../../docs/DISENO.md#el-rescoldo). Aquí, qué se midió y qué se descartó.

- 2026-12-31, **un tope a cada golpe hace la pelea, no la vida.** Con nueve partes y ninguna que un golpe se salte, la duración depende de cuántas veces se le abre, y la vida solo la ajusta. Las tres de la costra son pequeñas (7%), porque poco la atraviesa; las otras seis, del 13%. Con nueve iguales, las fases 2 y 3 duraban 15 y 9 s frente a 33 la primera.
- **La lava que lo quema todo era un abuso.** El ticket pedía que lo plantado madurara y despertara: plantar bajo la lava habría dado plantas despiertas gratis, tres por bancal. Solo despierta lo que ya se ve alto (45% de lo que tarda en crecer); lo pequeño se quema.
- **La costra no contaba hasta que el chile dejó de enfriarse en el mismo tick.** El jefe andando pasaba a estar al rojo y volvía a andar antes de que nadie disparara, y las tablas no lo decían: `sinFuego` y `adaptativa` tardaban casi lo mismo. Lo encontró la prueba. Con dos personas en la normal, la costra dura 31 s con chile y 59 sin él.
- **`sinChile` no mide el chile contra él:** esa estrategia no se lo *da* a la bestia, pero lo dispara. De ahí `sinFuego`.
- **Tres fallos de los bots parecían del jefe.** Esquivaban la lava dividiendo por su velocidad, que es cero, y se quedaban andando hacia ninguna parte: `adaptativa` ganaba menos que `medio`. Defendían el corazón mientras él estuviera allí, y la boca está a 262 px: el hambre quitaba 110 puntos de vida a la bestia. Y nadie iba a ponerlo al rojo.
- **La furia crece con el cuadrado del tiempo.** En línea recta, o castigaba las peleas de 100 s o dejaba durar algunas 250. Así, a los 90 s sus golpes son el doble y a los tres minutos, diez veces más.
- **Tras golpear el suelo, muerde.** Con alguien pegado a él golpeaba una y otra vez y no llegaba nunca al corazón.

Relacionado: [la Reina del nido](the-nest-queen.md), [cada día, un bioma](a-biome-a-day.md).
