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

## Sus tres fases y su vuelta (issue #161)

Medido con `pnpm equilibrio`, de 40 a 120 partidas por equipo, sobre `main` con el Rescoldo y el pueblo.

- 2026-12-31, **las plantas ya no la vencen solas.** Como al Rescoldo: gastan cada parte de su vida, y arrancarla pide un disparo. `noDispara` pasa del bosque 0 de 240 veces; antes, unas dos de cada tres con tres personas.
- **Eso volvió eterna otra pelea.** Pasada su paciencia aún se paraba a golpear a las plantas, porque si no la mataban. Ya no pueden, y la tenían quieta: `aguantaReina` llegó a 341 s con cuatro. Ahora no se para por nadie, y en la tercera fase, medio minuto más tarde, deja de embestir y se queda en el corazón: embistiendo mordía una vez cada 10 s, y la calabaza curaba más.
- **En el bosque, aguantarla aún sale a cuenta:** `aguantaReina` pasa ese tramo unas veces sí y otras no, y las dos medidas del 31 de diciembre no coinciden: 20, 47 y 58% con 1, 2 y 4 personas en la revisión, y 5, 33 y 22 (27 con 3) en 60 partidas por equipo con el Hambre Blanca ya dentro. No se ha mirado por qué. El viaje lo ganó una vez de 240. Queda para el ajuste final: hay que medirlo otra vez antes de mover nada.
- **Con los tres jefes** (mismo día, 60 partidas por equipo, ±12): `medio` gana el viaje el 40, 70, 58 y 78%, y `aLoMismo`, el 60 y ninguna en equipo. En la segunda etapa `medio` en equipo no pierde nunca; todo se decide en la última. `ignoraReina` ya no gana ninguna de 240. En la alta, `adaptativa` gana el 70, 78, 83 y 75%, por encima del 45-75 que se busca; antes del Hambre Blanca era el 49, 41, 51 y 56.
- **Va a por quien la hirió el último, no a por quien más la ha herido,** como pedía el ticket. Así se la puede llamar para que choque; con el que más, siempre iba a por la misma persona, que no podía hacer nada por cambiarlo.
- **El primer tramo no debía cambiar, y cambió en un sitio:** en la alta, `medio` con cuatro lo pasaba el 21% y bajó al 5. Ni las embestidas ni lo que se cura movían esa cifra; sus nidos, casi nada (7,5% con la mitad dentro); su vida, sí. En la alta tiene menos con tres y con cuatro (`toughness`, en su archivo), y vuelve al 19. Bajar solo la de cuatro la dejaba por debajo de la de tres, y quien se va no debe hacerla más dura.
- **En la normal, `medio` en solitario lo pasa el 65%** (era el 68), y en equipo, siempre. `ignoraReina` lo pasa el 18%, y no gana el viaje casi nunca (5% en solitario, 0 en equipo; antes, 5, 7, 15 y 12).
- **La que vuelve cambió otra vez con los tres jefes:** menos vida, más mordisco y 20 s menos de paciencia, y trae el bosque consigo. Por qué, en [las tres etapas](three-stretches.md). Lo que sigue es de antes.
- **La que vuelve necesitó 85 de vida, no 50.** Con 50, `medio` en equipo ganaba el viaje el 79, 90 y 93%. Con 85 y un factor por equipo, 33, 62, 54 y 65% con 1, 2, 3 y 4, y `adaptativa`, casi siempre. En la alta, `adaptativa` gana el 49, 41, 51 y 56%.
- **Quitarle vida a la bestia no servía para ajustarla:** que muerda 9 y no 6, o que el falso amanecer cure un 20% y no la mitad, no movía nada.
- **Las dos peleas de la última noche duran, juntas, entre dos y tres minutos:** el Rescoldo cae hacia el segundo 60 con `adaptativa` y al 89 con `medio`, y ella, 63 y 90 s después de subir. En el bosque cae en 24 y 38 s.
- **Los principiantes (`aLoMismo`) en equipo no ganan el viaje ninguna vez.** La mayoría cae antes de verla: pasan el segundo tramo un tercio de las veces. Queda para el ajuste de los tres tramos juntos.
- **Se estiraba hasta desaparecer** al poner un nido o romperse el vestido. Su altura salía del primer clip que se repite, y esa parte del arte no tiene ninguno: medía 0.
- **Cada parte del código con sonidos necesita su momento.** Con `boss` para las dos, la segunda en llegar borraba los de la primera, y los avisos salían tarde.
- **Sus dibujos nuevos no caben entre los que se descargan siempre.** Se piden al acercarse el paso, y los de un jefe que ya no va a volver se sueltan.
- **La ficha de las dos llega con `queen`** (hasta el 2026-12-31, con `boss` y `fury`), y lo que solo hace sin vestido (la carrera, la caída y sus sonidos), con `fury`.

## Para los jefes que vengan

- **Cuál viene** lo dice una sola función, `bossesOf` (`systems/spawns.ts`). Hoy devuelve todos; para que dependa del bioma basta con que mire `w.biome`. Lo que se dice de cada uno está en su ficha (`words`).
- **Fases:** `brood` cuenta las veces que se ha escondido, que es la parte de su vida que le queda. `think` puede mirarlo sin campos nuevos, pero por la red no viaja: una fase que se vea ha de ser un estado propio.
- **Topes:** cada enemigo ocupa lo mismo en el snapshot, sea o no jefe, y caben hasta 32 estados por jefe (hoy ella tiene 21). Lo que alarga la pelea es otra cosa: a los 45 s deja de comer, y después del segundo 37 no llegan oleadas.

Relacionado: [la última noche](the-last-night.md), [biomas y última noche](biomes-and-last-night.md).

## Si nadie la ataca, se rehace (issue #228)

- 2026-12-31. **Dejarla estar salía a cuenta en el bosque.** En la normal, `aguantaReina` pasaba esa etapa el 5, 23, 33 y 26% de las veces con 1, 2, 3 y 4 (100 partidas por equipo; tope, 20), e `ignoraReina`, el 23, 23, 25 y 28 (40 partidas; tope, 10). Ninguna de las dos le apunta: a la primera le ganan las plantas despiertas, y a la segunda, las piedras que van para otros.
- **La regla:** con el vestido puesto, cada 12 s sin que nadie la ataque recupera un 30% de su vida, también las partes que había perdido. Tarda 2 s, se ve venir y el primer golpe de alguien lo corta. Que le quiten un 6% pone la espera a cero.
- **`ignoraReina` peleaba sin querer, y por eso cambió el bot.** Si ningún disparo de una persona la hiere, no pasa de ella nunca (0 de 240, ya con las reglas de antes). Ahora no dispara si ella está en medio, y mide lo que dice su nombre: 1, 0, 0 y 0% (100 partidas). **Una cifra suya de antes de este día no se compara con una de después.** El bot de antes sigue con el nombre de `aCiegasReina`, sin objetivo: 15, 14, 20 y 26% (100 partidas).
- **`aguantaReina`,** que no ha cambiado, baja a 5, 12, 16 y 18% (200, 200, 500 y 150 partidas).
- **Quien pelea, aunque sea mal, casi no lo nota.** En solitario se rehace ante `medio` en el 9% de las partidas y ante `aLoMismo` en el 12 (150 de cada uno), así que no hace falta un plazo más largo para quien juega solo. `medio` y `aLoMismo` pasan la etapa lo mismo que antes. En la alta, `adaptativa` con dos baja de 82 a 79 (300 partidas, ±6).
- **El rato que está escondida no cuenta.** Contándolo, a `aLoMismo` en solitario se le rehacía en el 27% de las partidas, y nadie habría podido evitarlo.
- **Que cualquier golpe ponga la espera a cero no basta:** con una piedra perdida cada 12 s no se rehacía nunca, y `aguantaReina` seguía en 8, 15, 35 y 20. Pedir más de un 6% sí la baja (con un 10, a 13-15), pero a costa de tres puntos de `adaptativa` en la alta.
- **El fuego de alguien del equipo es un ataque:** ardiendo no empieza a rehacerse, lo que le quema cuenta para ese 6%, y si empieza a arder a mitad, se corta. Antes ardía y se rehacía igual, y si el fuego le quitaba una parte a mitad, se escondía y al volver empezaba otra vez.
- **«Fuego lento» no apaga la regla:** en 60 partidas, ante `aguantaReina` se rehace en el 53, 63 y 75% de las peleas con 1, 2 y 4 si todos la llevan, y en el 54, 65 y 76% sin obligar a nada.
- **Atacarla solo a ratos basta para ganar, pero cuesta más:** en solitario, 6 s de cada 20, se le gana el 58% de las veces, frente al 75% de antes (medido en la revisión del cambio).
- **El consejo se dice mientras aún se puede cortar.** Los consejos esperan a que no haya nada más que leer, y este salía cuando ya se había rehecho, porque antes estaba «¡Vuelve la Reina por la derecha!». Los que solo sirven en ese momento (`now`, en la ficha) quitan de en medio los avisos corrientes, pero no uno de peligro ni las letras grandes.
- **Se descartó:** que llamara más nidos (sin atacarla se pasaba hasta el 97% en solitario: cada nido trae botín), que la subida creciera cada vez, y que se rehiciera también sin vestido, que no cambiaban el resultado.

## Quien se queda solo ante un jefe (issue #229)

- 2026-12-31. Si de cuatro se iban tres al llegar la última pelea, quien se quedaba la perdía siempre (0 de 30), con una Reina de 8.871 de vida en lugar de 1.839. Contaba casi entero (`justGone`, 0,85) a quien había trabajado ese día, y toda la noche.
- **Ahora los olvida poco a poco** (`forgets`, 8 s) y solo cuenta los bancales que cada uno puede atender (`tends`, 2 en la normal y 1,3 en la alta). Quien se queda solo gana 40 de 60 en la normal y 43 de 97 en la alta.
- **Olvidar más deprisa no era lo que faltaba:** con 4 o 2 s en lugar de 8, en la alta, 10 y 11 de 50, frente a 9. Lo que mandaba era `leftBeds`: sin él, 35 de 50.
- **Se descartó bajar `leftBeds` en la alta** (0,1): daba lo mismo a quien se queda solo (44 de 97), pero también ablandaba al jefe cuando falta uno, y `seEsconde` con tres empataba con `adaptativa` (67 y 65).
- **La parte de su vida que lleva el jefe de la última etapa (`beforeHer`) es la de cuantos han jugado,** no la de los presentes: en la alta es 0,6 con tres y 0,5 con cuatro, y al irse uno de cuatro el Rescoldo subía un 16% y el Hambre Blanca un 17%.
- **Sin resolver, y solo con la ruta fijada a mano:** en la alta, con el bosque de segunda etapa, la Reina sube un 6% de cuatro a tres por su propia tabla (`toughness`). En un viaje sorteado el bosque es siempre la primera, y ahí baja.
- **Irse justo antes de cada jefe y volver después no compensa** (`esquivaJefe`, viajes ganados de 60 en la alta, volviendo a los 10, 20 y 40 s): con dos, 44, 28 y 31, frente a 41 de quien no se va; con tres, 26, 27 y 17 frente a 30; con cuatro, 35, 25 y 15 frente a 48. Los 44 no se distinguen del azar.
