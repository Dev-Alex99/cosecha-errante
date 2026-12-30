# La última noche (issue #99)

Cómo es hoy está en [el diseño](../../docs/DISENO.md#la-última-noche-la-que-hay-que-superar). Aquí, qué se midió y qué se descartó.

- 2026-12-30, **la decisión es del propietario:** para ganar hay que superar la última noche. El jefe (#100) vendrá en ella; esta noche tenía que ser buena también sin él.
- **Una noche más, sin tocar nada, hundía a quien empieza:** `medio`, solo en la normal, bajaba de su banda. Por eso las demás noches de la normal pasaron de × 0,49 / 1 / 1,5 / 2 a × 0,4 / 0,8 / 1,2 / 1,6.
- **Más enemigos sin más no la llenan.** Con una noche corriente en el paso, `adaptativa` en la normal gana siempre y pasa entre el 46 y el 57% de esa noche sin nadie en el caparazón, y en la alta sigue en el techo:

| `adaptativa`, en la última noche | 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| Normal, noche corriente: enemigos a la vez de media / % del tiempo sin ninguno | 1,1 / 46 | 1,3 / 51 | 1,5 / 55 | 1,8 / 55 |
| Normal, con oleadas | 1,5 / 34 | 3,4 / 29 | 5,4 / 26 | 7,8 / 22 |
| Alta, noche corriente: % de victorias | 97 | 90 | 100 | 95 |
| Alta, con oleadas | 91 | 95 | 91 | 87 |

- **Lo que funcionó: que la siguiente oleada dependa de haber limpiado la anterior.** Quien no limpia nunca ve las de más. Por eso `medio`, solo, sigue en su banda (68%) mientras el que juega bien pasa miedo.
- **La regla de «los mismos por persona» se rompe solo aquí,** y solo por esas oleadas de más, que en equipo son mayores (× 0,6 y no × 0,4) porque un equipo limpia antes.
- **Frenar salía a cuenta** si la noche tardía era como las demás: más tiempo de granja, la misma noche. Con × 2,5 por cada noche de retraso, `frena` gana en la alta 45 41 46 40.
- **El chile vuelve a importar en equipo.** Con llegar como única meta, `sinChile` empataba con `adaptativa` ([por qué](a-biome-a-day.md#el-bot-plantaba-mal)). Ahora, en la alta, 97 77 83 75 frente a 91 95 91 87: solo, sigue dando igual.
- **Quien empieza en equipo perdía mucho antes de llegar.** Con una noche más, `aLoMismo` bajaba de 19 30 6 a 12 17 2 con 2, 3 y 4 en la normal. No era el paso: con 4, el 69% de las partidas acababa la primera noche (78% en `main`). De la vida que se pierde esa noche, dos tercios son mordiscos de parásitos, una cuarta parte de plantas despiertas y menos de una décima parte hambre.
- **La causa era la vida de la bestia.** Los enemigos crecen con el equipo y la vida no, así que cada descuido costaba lo mismo y había cuatro veces más. En la normal, el mordisco se reparte entre los que juegan (× 1 / 0,5 / 0,33 / 0,25). `aLoMismo` gana 45 70 48 (1000 partidas) y 49 72 50 con otra semilla (400). Con las noches × 0,85 / 1,3 / 1,7 eran 43 70 39, y sin repartir el mordisco, 13 18 1. Solo no cambia nada.
- **El miedo sigue,** porque vienen los mismos: con `adaptativa`, los enemigos a la vez, el tiempo sin ninguno, las heridas y las caídas de la última noche son idénticos. Los mordiscos de esa noche le quitan de 4 a 13 de vida, de 240.
- **Se descartó** que la última noche mordiera entero (33 37 16): el miedo medido no aumentaba y perdían quienes empiezan. Dejar las oleadas previstas en la mitad tampoco bastaba: 16 25 1.
- **`medio` en la alta** pasa de 22 y 67 a 5 y 15 con 3 y 4 jugadores: la alta vuelve a ser para quien mira la partida.
- **Si casi siempre pierde, ganar ya no dice nada.** La primera versión de sus bandas aceptaba perder siempre, y con la semilla de la puerta no notaba `perDay` 10 ni el maíz a 15, que `main` sí notaba. El daño del maíz, la prisa y la comida dada los notan mejor que las victorias.
- **Entrar o irse a mitad de la noche traía una horda.** Lo que cambiaba el equipo se sumaba a lo que quedaba por venir y salía en un tick, sin aviso: hasta 46 enemigos. Lo encontró la revisión, no las pruebas: ninguna cambiaba el equipo entre dos oleadas. Ahora lo trae la oleada siguiente. Con el caparazón lleno pasaba lo mismo: los que esperaban entraban a la vez, hasta 37.

Cifras de la alta: 100 partidas, semilla 1. Las de `medio`, 1000 y 2000.

## Lo que se vio al dibujarla

- **Una sola mancha de garras por cada sitio del que vienen parecía un ciempiés** cruzado sobre el caparazón. Se repartió en cinco grupos pequeños que siguen la curva del borde.
- **Avisos que llegan con la noche ya ganada** tapaban el amanecer. Desde el segundo 37 no se anuncia ninguna oleada, tampoco las previstas.
- **La luz del amanecer, fija, dejaba el día lavado.** Crece, barre y se va.
- **Una bestia parada parecía hambrienta,** porque no andar solo pasaba sin comida. Tiene dos posturas propias, esperar y aguantar.

Relacionado: [biomas y última noche](biomes-and-last-night.md), [más huertos cuanta más gente](beds-by-team.md), [cada día, un bioma](a-biome-a-day.md).
