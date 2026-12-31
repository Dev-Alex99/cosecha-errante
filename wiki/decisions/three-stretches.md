# Tres etapas (issue #160)

Cómo es hoy está en [el diseño](../../docs/DISENO.md#la-travesía-tres-etapas). Aquí, qué se midió y qué se descartó. Todo es del 31 dic 2026 y con un solo jefe, la Reina, en el bosque: el volcán y el hielo acaban con una última noche de asaltos hasta que tengan el suyo.

- **En cada paso la bestia recobra dos tercios de lo que perdió.** Una cantidad fija (80) ayudaba igual a quien llegaba entero que a quien llegaba en las últimas. Solo `medio`, 400 partidas en la normal:

  | Recobra | Acaba el viaje | Vida al entrar en la segunda etapa |
  |---|---|---|
  | 80 siempre | 32% | 210 |
  | La mitad de lo perdido | 34% | 196 |
  | **Dos tercios** | **35%** | **211** |
  | Cuatro quintos | 36% | 222 |

  Las victorias casi no cambian. Se eligió por lo otro: nadie empieza una etapa ya perdida.
- **Todo se conserva entre etapas,** así que cada una empieza con un equipo más fuerte. Con las mismas noches, las dos últimas eran un paseo. Por eso `NIGHT.byStretch` las multiplica por etapa, dificultad y número de jugadores.
- **En solitario, la segunda etapa no se multiplica.** Con × 1,4 y × 1,8, `medio` caía a menudo en las noches de antes: solo el 67% de las segundas etapas llegaba a su última noche. Con × 1 y × 1,4 llegan 86-89% y 93-97% (normal, tres veces 300 partidas). Con × 1,1 en la segunda no bastaba: 81% con dos de tres semillas.
- **Las mejoras de granja, primero.** El bot elegía armas, y en nueve días la granja da más: cada una se cobra todos los días que quedan. Ahora toma antes dos de granja (`FARM_FIRST`).
- **Las bandas solo juzgan la primera etapa.** El resto se mide y se enseña sin fallar: cuando lleguen los otros dos jefes, esos números cambiarán. Objetivo en la normal con los tres: `medio` en solitario, entre el 25 y el 40% del viaje; en equipo, entre el 45 y el 65. Con asaltos en lugar de los dos que faltan, en solitario gana entre el 43 y el 47%, y en equipo, 77, 88 y 82% (60 de cada).
- **Quien empieza, en equipo, no acaba el viaje:** en la normal, `aLoMismo` gana el 61% solo y ninguna con dos, tres o cuatro (100 partidas de cada). Superan la segunda etapa entre el 25 y el 40% de las que la empiezan, y nunca la tercera. **La causa es que van todos a la vez a dar de comer,** no que las noches sean duras. Corrigiendo sus fallos de uno en uno (40 partidas, con dos y con cuatro):

  | Qué se corrige | 2 | 4 |
  |---|---|---|
  | Nada | 0% | 0% |
  | Solo uno da de comer | 55% | 38% |
  | Solo la mitad acude al corazón | 3% | 15% |
  | Se reparten los bancales | 0% | 3% |
  | Ven antes el aviso, o apuntan mejor, o miran más a menudo | 0% | 0% |

  La bestia recibe casi la misma comida por minuto. Lo que cambia es que se despiertan muchas menos plantas y el corazón pierde mucha menos vida. Es un bot: dice qué fallo pesa más, no que la gente lo cometa.
- **En el suelo caben 80 unidades** (`PICKUP.most`), y al pasarse desaparecen las más antiguas. En partidas tan largas, quien solo plantaba maíz dejaba tantas que un snapshot llegaba a 1.750 bytes, y no debe pasar de 1.400. Con el tope, el mayor es de 1.337 (`maiz`, cuatro, alta, 100 partidas). No resuelve el #174, que pide que nada se pierda.
- **Un bioma ocupa unos 3 MB en la tarjeta gráfica,** no los 15 que se suponían. El que queda atrás se suelta a los 10 s de dejar de verse, y el siguiente se pide en el paso. `pnpm medir biomas` cuenta lo que queda imagen por imagen: midiendo el total, la textura de las luces, que cambia de tamaño con la cámara, tapaba lo demás.
- **El juego no espera a la bestia.** Se para a ver salir el sol, pero la partida sigue, así que lo que ha dejado de andar lo recupera después, un 35% más deprisa (`render/way.ts`). La cámara se aleja mientras tanto y el nombre del bioma sale cuando ya se ve entrar.

Relacionado: [la última noche](the-last-night.md), [cada día, un bioma](a-biome-a-day.md), [lo que se construye al amanecer](a-choice-at-dawn.md), [la Reina del nido](the-nest-queen.md).
