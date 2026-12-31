# La Reina del nido (issue #100)

Cómo es hoy está en [el diseño](../../docs/DISENO.md#la-reina-del-nido). Aquí, qué se midió y qué se descartó.

- 2026-12-30, **su muerte es el amanecer.** El final del #150 (la luz que barre el caparazón) no se rehízo: la Reina para el reloj al final de la noche y, al caer, lo suelta. Muere ella primero, y la luz llega a los demás medio segundo después.
- **Sin esconderse caía de una descarga.** Cuatro personas con el almacén lleno la mataban antes de que comiera la primera planta. Con cada cuarto de vida se esconde y ningún golpe se salta ese límite: así la pelea dura más de 20 s con cualquier número de jugadores.
- **Las plantas despiertas no la tocaban.** Iban a por las personas, y le quitaban casi nada, como a los parásitos. Ahora la prefieren a 200 px: de un 10 a un 14% de su vida en la alta, y hasta un 21% con quien no cosecha esa noche.
- **Una sola calabaza la mataba** cuando ya solo iba a por el corazón: 14 golpes de 43 sin respuesta, y `ignoraReina` ganaba 1 de cada 100. Desde entonces se para a golpear a las plantas también en ese momento, y no gana ninguna de 200. Subirle la vida, el mordisco o dejar que se curara en el corazón lo bajaban, pero no a cero.
- **Su mordisco no se reparte.** El reparto (`BEAST.bittenByTeam`) existe porque con más gente hay más parásitos; de ella hay una. Repartido, con cuatro mordía 2,5 cada dos segundos y dejarla allí salía gratis.
- **La alta se juega contra muchos a la vez,** y un disparo da a varios: la misma vida en un solo cuerpo cuesta más. Con cuatro, `adaptativa` gastaba en ella la munición que faltaba para la horda y bajaba a 50%. De ahí nació `LAST_NIGHT.toughness`. En la alta, con tres y cuatro, desde el 30 de diciembre viene menos horda (`planned` × 0,42) y ella tiene más vida. En la normal, × 0,95 y 0,85 con tres y cuatro, para que quien empieza no gane menos que antes de ella.
- **Se descartó** que los bots dejaran de dar de comer para guardar munición contra ella: en la alta ganaban menos.
- **Dónde come importa tanto como cuánto.** Comía encima de la planta y la tapaba. Come desde detrás, a 10 px, y así también se ve el aviso de las que van a despertar.
- **Que faltara uno ganaba más que estar todos,** 94 y 82% frente a 78 y 62% en la alta, con tres y cuatro. Con cuatro ya pasaba antes de ella (93 y 86%, 200 partidas): quien se queda tiene el huerto de todos y la horda de uno menos, llega antes al paso, y llegar una noche tarde multiplica la horda. Ella lo agrandaba: su vida subía de cuatro a tres personas. Ahora crece siempre con el equipo, cuenta en parte las parcelas de quien se fue (`leftBeds`) y la noche tardía pesa menos con tres y cuatro. Con lo que se construye en el caparazón (#111), 500 partidas: 62 72 86 frente a 80 87 82. Con cuatro sigue algo por encima, como antes de ella: los dos ganan casi todas las que llegan a tiempo y 2 de cada 3 de las que llegan una noche tarde, pero quien se queda llega a tiempo 7 de cada 10 veces y el equipo entero, 5.
- **El bancal que construye el equipo no es de nadie:** al principio contaba como el de otra persona, y quien jugaba solo en la alta y lo elegía la tenía un 60% más dura.
- **Quien se esconde al anochecer cuenta casi entero** (`justGone`): al 55% del resto de la noche, `seEsconde` ganaba con tres 95 frente a 85.
- **No basta con quitarle vida a ella:** de × 0,6 a × 0,4 con cuatro, `adaptativa` solo pasaba de 59 a 65%. Lo que mataba era la horda de la quinta noche, de la que ganaba 6 de 39.
- **Se la podía aguantar diez minutos** dando calabaza a la bestia y dejando que las plantas despiertas la pararan (`aguantaReina`). Desde los 45 s sus golpes crecen; con eso, la más larga de 98 peleas dura 121 s. Con 15 s en lugar de 30 para cada subida, la más larga bajaba solo 9 s, y las peleas largas y honradas también lo pagaban.
- **El chile decide partidas en equipo** ([lo que faltaba saber](a-biome-a-day.md#el-bot-plantaba-mal)): en la alta, `sinChile` 88 57 73 76 frente a 87 80 87 82 de `adaptativa` (500 partidas). Es la horda la que lo castiga: con cuatro, donde viene menos, la distancia es corta.

## Su dibujo y su sonido (issue #101)

- 2026-12-30, **el atlas empezó en 118 kB y quedó en unos 87.** Lo que más bajó: partirla en dos capas (el vestido en `legs`, lo demás en `body`), porque medio cuerpo se repite entre fotogramas; usar las mismas cuatro posturas del vestido en todos los clips, y poner en `glow` los ojos que parpadean y los trozos que vuelan.
- **Los tiros a la cabeza la atravesaban.** Se dibuja con 89 px de ancho y unos 105 de alto, y solo contaba un círculo en los pies. Agrandar el círculo hacía que también la golpeara lo que pasa por detrás. Ahora un disparo le da a cualquier altura solo si va hacia ella (`tall` y `reaches`).
- **Con eso, las plantas despiertas le quitan más:** con `adaptativa`, de un 11 a un 32% de su vida, y antes de un 1 a un 20, porque ya no le da solo el grano del centro. Las victorias no cambian (60 partidas por equipo, en la normal y en la alta), y en la alta `ignoraReina` sigue sin ganar ninguna de 240. Si algún día sobra, el número que hay que bajar es lo que le quita cada grano (`hurtsBoss`).
- **El sol espera a su vestido.** Salía a los 0,4 s, cuando ella aún caía, y la cámara se iba con él: no se la veía morir. Ahora sale al reventar el vestido, a los 1,15 s, y la cámara se queda con ella hasta los 2,7 s.
- **Su muerte sonaba a −6,7 LUFS,** más de cuatro por encima de la explosión. Bajó a unos −9, que sigue siendo lo más fuerte del juego.
- **Ya dibujado para la última fase (#161):** `nest-queen.shed`, el vestido que revienta con ella viva; no pesa nada, porque usa los fotogramas de su muerte. Las posturas de correr y embestir sin vestido están en `freed` (`art/queen/freed.ts`), sin empaquetar: unos 2 kB por fotograma.

## Para los jefes que vengan

- **Cuál viene** lo dice una sola función, `bossesOf` (`systems/spawns.ts`). Hoy devuelve todos; para que dependa del bioma basta con que mire `w.biome`. Lo que se dice de cada uno está en su ficha (`words`).
- **Fases:** `brood` cuenta las veces que se ha escondido, que es la parte de su vida que le queda. `think` puede mirarlo sin campos nuevos, pero por la red no viaja: una fase que se vea ha de ser un estado propio.
- **Topes:** cada enemigo ocupa lo mismo en el snapshot, sea o no jefe, y caben hasta 32 estados por jefe (hoy ella tiene 10). Lo que alarga la pelea es otra cosa: a los 45 s deja de comer, y después del segundo 37 no llegan oleadas.

Relacionado: [la última noche](the-last-night.md), [biomas y última noche](biomes-and-last-night.md).
