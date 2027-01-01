# Cosecha Errante: guía para agentes

Cooperativo de acción y granja para 1-4 jugadores en el navegador. Toda mecánica debe reforzar una de sus dos decisiones: **disparar el cultivo o dárselo a la bestia**, y **cosecharlo ya o dejar que madure de más**. El resto del diseño está en [docs/DISENO.md](docs/DISENO.md).

Lo que ya se probó, se midió o se descartó, con su fecha, está en la [wiki](wiki/index.md): busca ahí antes de repetirlo.

## Idioma

- **Inglés:** código, comentarios nuevos, identificadores, ramas y commits (Conventional Commits).
- **Español:** textos del juego, documentación, issues y PR.

## Paquetes

| Paquete | Contiene | Puede importar |
|---|---|---|
| `packages/shared` | Simulación, protocolo y `GameHost`. Los números generales, en `config.ts`; los de cada cultivo o enemigo, en su archivo de `content/` | Solo sus propios archivos: ni DOM, ni Node, ni reloj, ni azar sin semilla |
| `packages/server` | Salas, reconexión y reloj sobre WebSocket | `@ce/shared` y Node |
| `packages/client` | Pixi, interfaz en DOM, audio y entrada | `@ce/shared` y el navegador |

El servidor manda: el cliente envía inputs y dibuja lo que recibe. El modo solo usa el mismo `GameHost` dentro de la página, así que una mecánica se escribe una vez, en `shared`, con su prueba. Las pruebas van en `packages/<paquete>/test/` y se llaman `*.test.ts`.

## La puerta

```sh
pnpm install
pnpm verify
```

Un cambio está terminado cuando `pnpm verify` sale con código 0 en tu worktree. Tarda unos 26 s, se detiene en la primera fase que falla y deja la salida completa en `.verify/<fase>.log`. En CI va repartida en cinco máquinas (`MACHINES`, en `scripts/gate.mjs`), para que nada que mida tiempo comparta la suya; `pnpm verify <máquina>` ejecuta una parte, y el trabajo `verify` solo pasa si pasan todas. `pnpm format` corrige el formato.

**Lo que se salta.** Si, desde que tu rama se separó de `origin/main`, solo cambió código de `packages/client`, de `packages/server` o de los dos, no se ejecutan las pruebas de los paquetes que no lo usan, y una línea `skip` lo dice al final. Lo deciden los `package.json`, no una lista. Las pruebas de `scripts/` se ejecutan siempre; con cualquier otro cambio que no sea documentación, todas; y en CI, también todas. `pnpm test` las ejecuta aquí.

**El tiempo también se cuida,** porque cada agente la pasa muchas veces. Al final dice qué archivos de prueba tardan más y, si se pasa de su límite (`scripts/gate.mjs`), una línea `SLOW`. Con la máquina ocupada, repite antes de sacar conclusiones; si `main` tarda menos, lo que hay que abaratar es tu cambio, no subir el límite. Otra línea `SLOW` avisa si cuesta bastante más simular el juego, con los bots que lo juegan o sin ellos. También se mueve con la máquina ocupada: `pnpm ritmo --contra origin/main` mide las dos versiones seguidas y dice si es por tu cambio.

- **Una prueba que abre el juego** usa `sharedBrowser` y `sharedClient` (`scripts/ver/shared.ts`) y va en `BROWSER_TESTS` (`scripts/files.mjs`): cuesta una página, no un Chrome y un build. Uno propio, solo si la prueba es sobre abrirlo o cerrarlo. Si espera al reloj real (`scripts/ver/live.ts`), va en `scripts/live/`, en un archivo apuntado en `LIVE_PARTS` (`scripts/files.mjs`): ahí esperan todas a la vez. Sus páginas no calculan los sonidos; quien los escuche pone `isHeard`, y lo que se lanza sin esperarlo va en `live.meanwhile`.
- **Una página que se mueve sola y nadie mira** se abre con `unwatched` (`scripts/ver/browser.ts`). En CI no hay tarjeta gráfica, y pintar una sola ocupa más de un núcleo.
- **Las pruebas de `packages/`** comparten proceso, salvo las que usan `vi.mock`: lo que una cambie fuera de sí misma, lo deshace.
- **Una prueba que necesita dos paquetes que no se usan entre sí** va en `scripts/`. En `packages/` se saltaría cuando cambia el otro, y el lint la rechaza.

**Sin atajos:** cuando una regla, un tipo o una prueba se queje, arregla la causa. Si la regla te parece equivocada o el ticket no encaja con el código, dilo en el issue y espera respuesta; las reglas, los topes y las pruebas no se silencian ni se relajan para pasar. Una excepción acordada en el issue se escribe con su regla y su motivo: `// oxlint-disable-next-line <regla> -- <motivo>`.

Lo que la máquina no puede juzgar está en [CODING_STANDARDS.md](CODING_STANDARDS.md): léelo antes de escribir o revisar código.

## Añadir un cultivo, un enemigo o un disparo

Vive en dos archivos con el mismo nombre: en `packages/shared/src/content/`, sus números; en `packages/client/src/entities/`, su **ficha**: cómo se ve, qué luz da y cómo suena. `defs.ts` y `card.ts` dicen qué debe tener cada uno.

1. **Id:** en `ids.ts`, el primero libre de los reservados para su familia. Un id no cambia ni se reutiliza nunca.
2. **Archivos:** `crops/<cultivo>.ts` con `enemies/awakened-<cultivo>.ts`, o `enemies/<enemigo>.ts`. Lo que **hace** un enemigo (`think`, `struck`, `crack`) va aparte, en `minds/<enemigo>.ts`, y lo que hacen varios, en `minds/moves.ts`. También lo que hace un disparo al caer (`lands`) o mientras sigue en el suelo (`stays`), y un cultivo que no dispara, apuntado en `LANDINGS`, `STAYS` o `USES` (`minds/index.ts`): quien juega con servidor no descarga `minds/`, `systems/` ni `world.ts`, y el build falla si algo del cliente los necesita para jugar.
3. **Ficha:** `entities/crops/` o `entities/enemies/`. Sus dibujos, en `art/drawings/` ([cómo](#dibujar-un-clip)). `art/drawings.ts` solo tiene las cifras y la flecha. `pnpm romper` no quita píxeles de ninguno.
4. **Registro:** los `index.ts` de `content/`, `content/minds/` y `entities/`. **La ficha de un jefe, no:** exporta con sus disparos y sus golpes un `BossCards`, que `parts/<jefe>.ts` da como `cards`, y una línea de `entities/stand-in.ts` dice cómo se le ve hasta que llega; cómo se le nombra al contar el viaje, en `telling.ts`. `pnpm typecheck` nombra lo que falte.
5. **Míralo:** `pnpm ver granja` enseña los tres de siempre, `pnpm ver cebollas`, la cebolla, y `pnpm ver enemigos`, un enemigo de cada. `pnpm ver percances` enseña lo que hacen: alguien cae, otro se levanta y las langostas comen.

Actúa sobre la partida con los métodos del `World` que recibe; no importa el registro ni `world.ts`, y el lint rechaza ese ciclo. `content.test.ts` prueba por sí solo las reglas comunes a todo contenido: en la prueba nueva va lo que solo hace el tuyo.

**Un enemigo** declara en `states` todo lo que puede estar haciendo:

- Nace en el primero. `think` se ejecuta una vez por tick, mira `e.state` y `e.age` (ticks que lleva en él) y cambia con `enter(e, 'otro')`.
- Pon `ticks` si siempre dura lo mismo: el cliente sabe así cuándo caerá el golpe. `untouchable` hace que nada le dé ni lo empuje.
- Si usa `attackHeart`, `bite` o `shootFrom`, declara también `...COMMON`. Un golpe propio lleva nombres propios, no `warn`.
- Su ficha pide un clip y un sonido para cada estado. El sonido suena una vez, cuando el estado empieza a verse. Aparte de los estados están `birth` (aparece), `struck` (qué se ve y se oye de cada golpe que recibe), `burning` (encima de lo que haga, mientras arde) y `death`. `rings` dibuja en el suelo hasta dónde llega el golpe, o desde dónde si dentro se está a salvo, y `alarms`, un aviso mientras va al corazón porque nadie la atiende.
- **Planta despierta:** declara `...LOOSE` y empieza `think` con `if (goLoose(w, e)) return;`.
- **Un estado puede tener su propia coraza** (`armour`), en lugar de la del archivo, y ser más blando con las plantas despiertas (`frail`). Quien reste coraza la pide con `armourOf`, y el golpe de una planta despierta es `w.trample`.
- **Parásito:** `nights` dice con qué peso viene cada noche. **Jefe:** entra en `BOSSES`, y viene en la última noche del bioma que lo nombra en `boss` (`content/biomes/`), que no acaba mientras viva uno; al morir solo suelta lo que diga `yields`, en su mente. Su `hp` es por cada punto de los enemigos cuyo sitio ocupa (`takes`), y `struck`, en su mente, lo que hace al recibir un golpe; si es de una planta despierta (`NO_OWNER`), `wearOut` (`minds/moves.ts`) deja que lo gaste sin tumbarlo. Lo que hacen todos está también ahí: perder una parte de la vida (`losesPart`), enfurecerse (`rage`) y buscar el bancal con más que perder (`richest`). `falls` es lo que se lleva con él al caer, y `yields`, cuántas unidades de cada cultivo saltan de sus restos cuando el cuerpo ya ha caído (`SPOILS`, en `config.ts`): antes no se ven ni se pueden recoger. Ya en el suelo llevan `stays` (`Pickup`): no caducan, no se juntan con lo demás y se van cuando la bestia deja el pueblo (`setOff`). Las dos Reinas comparten lo que hacen (`minds/queen.ts`), y sus números están en `FIRST_REIGN` y `LAST_REIGN` (`content/enemies/`). Su ficha lleva en `words` lo que se dice de él (un consejo que nombra un cultivo recibe los que se llevan, y no nombra otro: `openersOf` da los que abren nidos); cómo se ve su vida arriba, con las dos partes en las que cambia, va en `entities/banes.ts`; en `feet`, cuánto por debajo de su sitio pisa; en `treads`, lo que pasa cada vez que cae su peso, y en `leaves`, la huella que deja, con una entrada por cada forma de andar; en `lanes`, el camino que va a recorrer, dibujado en el suelo; en `moments`, lo que salta una vez en un tick de un estado; en `vigour`, cuánto se tensa en cada estado y qué suelta, para que respire, lata y tiemble sin gastar fotogramas; en `beneath`, los estados en los que está bajo el caparazón, y en `returns`, lo que se ve donde va a volver a salir. Si es más alto que su círculo, `tall` dice hasta dónde le da un disparo. **Nido:** `armour` es lo que resta a cada golpe, y `crack`, lo que hace al romperse; lo que suelta lo decide `hatch` (`systems/spawns.ts`).

**Lo que se queda en el suelo** (la lava) es un disparo sin velocidad con `stays`, y en su ficha, `flat`. Una nube (el Llanto) lleva además `sheer`, que la pone debajo de lo que avisa o hace daño, y `yields`, que la aclara donde hay algo de eso. Quien recorra `w.projectiles` cuenta con que alguno esté quieto.

**El hielo del Hambre Blanca** está en `enemies/hunger-ice.ts` y `minds/hunger-ice.ts`: `frozen` en una parcela, `w.iced` en el almacén y `w.dimmed` en los faroles. El sitio que queda es `w.room()`, y un farol de `w.dimmed` no cuenta como luz.

Un arma busca a quién dar con `w.targets()`, nunca en `w.enemies`.

**Un cultivo** declara en `effect` qué le hace a la bestia que se lo come, además de alimentarla, o `null`. Lo que dura (`haste`, `tearful`) viaja en el snapshot, y `atNightfall` (`journey.ts`) cuenta con ello. Su ficha dice en `given` cómo reacciona ella; en `refused`, cómo lo rechaza cuando está llena y no le haría nada más (`pnpm ver harta`), y en `bead`, cómo es de pequeño en el almacén de la interfaz. Los dos llevan también `eaten`: qué le hace a la golosa, que come de todos.

**Antes de despertar,** su ficha dice en `waking` lo que hace la planta (`rises`, `bursts`, `gathers`), su cara (`face`) y su color; los dibujos salen de `waker` (`art/waking.ts`), y su llamada es el sonido de `restless`. Lo común (latidos, grietas, raíces y flor) está en `entities/waking.ts` y `render/waking.ts`. Míralo con `pnpm ver aviso` y `pnpm ver avisos`. Dormida, mientras la bestia la vela, es un clip con tres posturas (`asleep` en su ficha), que sale de `sleeper` (`art/plants.ts`) y que mueve `render/vigil.ts`: `pnpm ver vela`.

**La ficha lo dice todo, también lo que no hay.** Sin efecto o sin luz se escribe `null`. Sin sonido, `'silent'` si es a propósito y `'missing'` si falta por hacer. Cuando otro suceso ya suena, un comentario dice cuál.

**Un suceso nuevo** (`Ev`) tiene su ficha en `entities/events.ts`; si es de una sola entidad, la exporta el archivo de esa entidad, como `boom` el de la calabaza. Se ve cuando la pantalla llega a ese momento, unos 100 ms después de que llegue la noticia. `Hit` dice en `target` a qué ha dado, y su ficha es `struck`.

**Lo que hace un jugador** (`Deed`: disparar, plantar, caer…) viaja en su estado con los ticks que hace que empezó, no en un suceso. `World.begin` lo empieza y `DEED_CARDS` (`entities/player.ts`) o `use`, en la ficha del cultivo, dicen el gesto del cuerpo, lo que se ve y lo que suena. El jugador local no espera al servidor: `own.ts` lo empieza al pulsar y lo deshace si el servidor no lo hizo. Una acción nueva que se pueda predecir se añade en los dos lados: en `act` (`systems/players.ts`) y en `Game.tick`.

**Lo que ningún suceso cuenta** pero se deduce de comparar dos snapshots (nace un enemigo, el botín está a punto de caducar, un disparo se acaba sin dar a nadie o atraviesa a alguien, alguien entra o se va) está en `changes.ts`. Mira ahí antes de añadir un suceso, que ocupa sitio en cada snapshot.

**Lo que se cuenta al acabar el viaje** (`Tale`: días, decisiones, qué quitó vida a la bestia y qué hizo cada uno) lo apunta `w.chronicle()` (`chronicle.ts`) y viaja una vez, en `RunState`. No es parte del estado del juego: ninguna regla lo lee. Quien quite vida a la bestia dice en `hurtBeast` quién ha sido, y un culpable nuevo entra en `Culprit` (`tale.ts`).

**Dónde está el viaje** (`Leg`: camino, paso, última noche, bajada al pueblo, pueblo y, tras el falso amanecer de la última etapa, `Return`: la noche en que vuelve la Reina; `isLastNight` vale para las dos) va en cada snapshot, y en qué etapa, en `RunState`: `stretch`, `since` (el día en que empezó) y `ahead`, el bioma que viene, para tenerlo pintado antes de llegar. `day` cuenta desde el principio del viaje; el de la etapa lo da `dayOfStretch` (`journey.ts`). Lo que se ve, se oye y se dice allí está en `entities/passing.ts` y `passing.ts`, que llegan con la parte `pass`, y sus números, en `LAST_NIGHT`.

**Un disparo que puede dar a más de uno** lleva en `hits` a cuántos. En `content/`, `keeps` es la parte de su golpe que queda para el siguiente; en su ficha, `through` es cómo se ve salir.

**Qué se puede poner en rojo.** Lo nuevo sale en las partidas de los bots, así que enseña en el PR la tabla de `pnpm equilibrio`.

- `equilibrio:corto` fuera de su banda: el juego es más fácil o más difícil. Ajusta el contenido o, si es lo que se buscaba, mide otra vez las bandas (`scripts/equilibrio/bands.ts`).
- `situations.test.ts`: ninguna partida grabada pasa por esa situación. Añade partidas en `games.ts`.
- Otra prueba: es un fallo tuyo, o la prueba dependía del contenido que había. Entonces se corrige sin que deje de notar lo suyo.

Un viaje lleva tres cultivos (`w.seeds`, `seeds.ts`), y los demás se quedan en casa: lo que reparta cultivos elige ahí, no en `CROPS`. Uno que no es de los de siempre lo abre una obra del pueblo, que lo nombra en `opens`: `canAskFor` mira el pueblo para decidir lo que vale de una orden o de un archivo, y `World.setSeeds` acepta cualquiera, para las escenas y los bots. En la sala se elige en `seed-choice.ts`, que llega con la parte `seeds` solo a quien tiene qué elegir (`OF_THE_CHOICE`), y `TOLD` dice en una línea qué se pierde sin cada uno.

**Un cultivo que no llevan todos** (la cebolla) no pesa a quien no lo lleva: sus dibujos, su planta despierta, sus sonidos y sus siluetas llegan con su parte, `parts/onion.ts`, que pide `OF_EACH_CROP` (`coming.ts`), y `stand-in.ts` dice cómo se ve hasta entonces. Quién llora y cuánto lo dibuja `render/weeping.ts`, que llega con ella; de dónde le caen las lágrimas a un jefe lo dice `eyes`, en su ficha. Míralo con `pnpm ver cebollas`, `llanto`, `llanto-jefe`, `cebolla-despierta` y `cebolla-boca`.

**Una vida por capas** (`layers`): un golpe quita como mucho una, y el resto se pierde. Si se pierde más de la mitad, el suceso es `Dull` en lugar de `Hit`. La ficha dice en `bare` cómo se ve con cada capa menos, y en `peels`, cómo salta.

**Lo que hace llorar** no detiene a un jefe: lo frena cada vez menos y, a los `TEARS.tires` ticks, sacude la cabeza y deja de notarlo un rato (`weepsOf`). Dos nubes no suman.

El bot de `medio` planta todos los cultivos. Los demás solo conocen un cultivo, su disparo o el aviso de un enemigo cuando se lo enseñas (`strategies.ts`, `strategist.ts` y `CROP_OF` en `usage.ts`). Hasta dónde llega un disparo lo saben todos por `reach.ts`: su alcance más el radio de quien lo recibe.

## Añadir una mejora, un bioma, una orden o un dato de la partida

- **Mejora:** su id en `ids.ts`, su archivo en `content/upgrades/` y el registro. El archivo dice qué multiplica y su `family`, arma o granja: cada oferta trae de las dos. Si es de un solo cultivo, `crop`: no se ofrece a quien no lo lleva. Servidor y cliente calculan lo mismo con `computeStats` (`stats.ts`), porque por la red solo viaja el id. Si cambia un número que hoy es igual para todos, pásalo a `BASE` en ese archivo.
  - **Ficha,** en `entities/upgrades/`, y su registro, en `entities/gifts.ts`: el dibujo y una línea que dice qué cambia. Lo que se ve cuando actúa una de granja es un suceso propio junto al de siempre (`eventsOf`, en `farm.ts`) o, si dura, un dato de la parcela.
  - **Bots:** en `packages/shared/test/larder.ts`, di cuándo conviene una de granja (`choose`).
  - **Míralo:** `pnpm ver savia --pasos "apuntar:-20:80 disparar:600 esperar:1500 mejoras esperar:500 captura"` enseña las cartas, `pnpm ver mejoras-noche`, las cartas en plena pelea, y `pnpm ver mejoras-granja`, las de granja en marcha.
  - **Del taller:** lleva en `crafted` el nivel que la abre y, en `against`, la que no puede salir con ella. A quien ya tiene una no le sale otra (`canOffer`, en `systems/sap.ts`). Da algo y quita algo: su ficha dice lo segundo en `loses`. Lo que cambia en la pantalla llega con la parte `crafts` (`parts/crafts.ts`), y lo que se le ve encima a quien la tiene (`entities/worn.ts`), con `gear`. Qué partes trae cada obra lo dice `OF_EACH_BUILDING` (`coming.ts`). Míralo con `pnpm ver mejoras-taller`, `taller-4` y el suyo (`fuego-lento`, `honda-roble`, `mazorca-prieta`, `calabaza-mecha`, `semilla-brava`, `espinas`, `sazon`, `carretilla`); `pnpm equilibrio --taller 2` la mide, y `soloTaller` y `sinTaller` son quien solo coge esas y quien las evita: a `soloTaller` se le compara con `sinTaller`, y no con `adaptativa`. Una nueva lleva además su bot `primero…`, que la toma de entrada, con `keepsFlames` y `saves`, como los demás: compáralo con `sinTaller` y con `primeroNada`, la carta vacía, porque ninguna puede valer lo mismo que ella (`--estrategias sinTaller,primeroNada,primeroMecha`; en la tabla corriente no salen).
- **Mejora del caparazón** (`Boon`), de todo el equipo: su id en `ids.ts`, su archivo en `content/boons/` y el registro. `levels` dice qué suma cada vez que se elige, y entre todas tiene que haber al menos tres para elegir en los ocho amaneceres (`boon-offers.test.ts`). `computeShell` (`shell.ts`) es el único sitio que lo calcula, también cuánto cabe en el almacén: pide `w.shell()`, nunca `BARN`. Su ficha, en `entities/boons/`, con el mismo registro; lo que se queda construido, en `entities/works.ts`, con un dibujo por nivel. Al bot se le enseña en `chooseBoon` (`larder.ts`), con una estrategia `siempre…` que la elija siempre. Míralo con `pnpm ver caparazon`, y la votación, con `eleccion` y `eleccion-4`.
- **Obra del pueblo** (`Building`): las cinco están en `content/buildings/`. Cada nivel dice qué pide (`needs`) y qué suma al caparazón (`adds`), que también entra en `computeShell`, o qué cultivos deja elegir (`opens`). Lo reconstruido es un `Village` (`village.ts`): datos sueltos con versión, que viajan en `RunState` y siguen en el viaje siguiente de la sala. Su ficha, en `entities/buildings.ts`, con un dibujo por nivel y su cartel. Se levanta por piezas: `raised` dice cuáles cambian con cada nivel (`entities/raised.ts`; si cambias un dibujo, `rebuilding.test.ts` enseña el mapa nuevo), y cómo caen y suenan está en `entities/raising.ts`, igual para todas. De la posada, el pueblo solo tiene la ruina: lo demás es `INN` (`entities/inn.ts`), que llega con la parte `guests`, y sin ella la ruina se queda. Lo que vuelve al pueblo con cada nivel está en `DETAILS`, en el mismo archivo, y los vecinos, en `entities/neighbours.ts`. La pasarela que tiende la bestia es un solo dibujo que el juego corta tabla a tabla (`WALKWAY`), y por dónde se anda lo dice `WAY` (`config.ts`): si mueves uno, mueve el otro. Míralo con `pnpm ver pueblo`, `pueblo-4`, `obra` (unas entregas), `granero` (acaba su último nivel), `pueblo-en-pie` (todo hecho, por la tarde), `mirador` (sube la torre), `semillero` (se levanta entero), `rumbo-4` (se vota la tierra siguiente), `partida` (la bestia se va) y `botin` (se va con lo de un jefe en el suelo).
- **Quien se hospeda en la posada** (`Guest`): su id en `ids.ts`, su archivo en `content/guests/` y el registro. `level` es el nivel de la posada que lo abre; `stats`, lo que tiene en lugar de lo de todos (las mejoras lo multiplican igual): pide siempre `computeStats(mejoras, guest)`. Nadie recibe más vida, daño ni comida. Lo que hace la cantora está en `song.ts`, y lo del arriero, en `choreAt` (`afar`) y `Ev.Toss`: fuera de la boca, cada unidad pide su pulsación (`Grip`). A quién sigue lo que despierta cuando hay un cabrero lo dice `preyOf` (`minds/moves.ts`) y, en el cliente, `victimOf` (`entities/victim.ts`): no es siempre el más cercano. Lo que le hace a la golosa cada cultivo está en su archivo (`eaten`), lo que dice la tecla y el color de las migas, en su ficha, y comer, en `choreAt`, después de todo lo que se pueda hacer allí. En el cliente, lo suyo llega con la parte `guests`, cuando la posada está en pie. La página donde cada quien elige el suyo, y su sombrero, es otra parte, `who` (`who.ts`); en `TOLD` (`who-texts.ts`) va lo que da y lo que quita cada uno. Pueden ir dos iguales. Las piezas que lleva encima están en `CARRIED` (`entities/worn.ts`) y se dibujan en `art/drawings/guest.ts`: cada una tiene un trozo del color del jugador, se mire por donde se mire. Con un huésped, de lo del taller solo se ve lo último. Su bot, en `strategies.ts` (`guests`), y ninguno debe ganar más que `adaptativa`. Míralos con `pnpm ver canto`, `canto-4`, `arriero`, `arriero-harta`, `arriero-sazon`, `arriero-noche`, `cabrero`, `cabrero-4`, `golosa` y `posada`.
- **Lo que se recuerda del grupo** (`Feat`, en `feats.ts`): se comprueba al sobrevivir a una etapa y al acabar una obra, y viaja en `Village`. Nunca dice quién lo hizo ni quién lo estropeó. Cada uno es además un sombrero que se pone cualquiera (`hatsOf`, desde el segundo nivel de la posada): su dibujo, su nombre y el color de su flor, en `HATS` (`entities/worn.ts`), y lo que hay que hacer para ganarlo, en `HAT_ASKS` (`who-texts.ts`). Cómo brota en el pueblo está en `render/honours.ts`, que llega con la parte `honours` (`pnpm ver sombreros`); los de la última etapa salen en el árbol del final (`pnpm ver final-4`).
- **Bioma:** su id en `ids.ts`, su archivo en `content/biomes/` con la regla que cambia y cómo se le dice al jugador, y el registro. El ritmo de las plantas sale de `paceOf` (`farm.ts`): lo que las acelere o las frene se multiplica ahí. Cada etapa va por uno: primero el bosque y después los demás, en el orden de la semilla (`biomeOn`); `World.setRoute`, antes de `start`, deja la partida entera en uno. Con el mirador, el equipo cambia ese orden desde el primer pueblo: pide `landsOf` o `landsNow` (`systems/stretches.ts`), nunca `biomeOn`.
  - **Paisaje:** en el cliente, tres archivos con su nombre: lo que pinta el código (`art/biomes/`), sus dibujos (`art/drawings/`, con su parte en `BIOME_PACKS`) y su ficha (`entities/biomes/`). Cómo se le llama en las órdenes y en la dirección, en `tour.ts`; lo que dice su carta cuando se vota adónde ir, en `ROAD_CARDS` (`entities/gifts.ts`). El motor no nombra a ninguno. [Cómo se hace](docs/ARTE.md#biomas).
  - **En el mapa del viaje,** su suelo, su paisaje y la figura de su jefe (`growth/journey.ts`); en el árbol del final, el color de sus flores (`growth/ending.ts`), y en las escenas del final, su tierra vista de lado (`epilogue/lands.ts`). `pnpm ver granja --pasos "captura pausa captura"` lo enseña en la pausa.
  - **Míralo y mídelo:** `pnpm ver granja --bioma hielo`; el paso a otro, con `--pasos "bioma:volcan rafaga:12:1500:todo"`; y `pnpm luz hielo`. Jugando en solitario con `pnpm dev`, `?bioma=bosque,hielo&cada=40`.
- **Orden de un jugador** (votar, elegir): su forma en `GameCommand` y cómo se lee en `GAME_COMMANDS` (`orders.ts`), su caso en `GameHost.command` y un método de `World` que comprueba si ahora se puede. Ese método se graba: `CALLS` y `RecordedWorld` en `recording.ts`. Ni `rooms.ts` ni el modo solo se tocan.
- **Lo que se descarga para una etapa** se suelta al dejarla atrás (`Countries.tidy`): los dibujos, el terreno y el ambiente. `pnpm medir biomas` dice si queda algo.
- **Lo que se encuentra otro día** (`Saved`): el pueblo y, si espera allí, el viaje (`saved.ts`). Un dato nuevo del mundo que siga contando al día siguiente va también en `Journey`: lo escribe `journeyOf`, lo devuelve `resume` y lo lee `readJourney`, que debe aceptar los archivos que ya hay, sin ese dato. Cuándo se guarda lo dice `Keeper`, igual para el servidor (`villages.ts`) y para el modo solo.
- **Dato que cambia pocas veces** (votos, bioma): un campo en `RunState` (`run.ts`). `GameHost` lo envía a cada jugador al entrar, al volver y cuando cambia; no hay que avisarle.

La mejora `Trial` es solo de las pruebas: ninguna partida la ofrece.

## Dibujar un clip

```sh
pnpm ver clip tick.bite                                        # el clip entero en una tira: cada fotograma y cada capa
pnpm ver enemigos --pasos "esperar:3000 rafaga:24:67:tick"     # en el juego, siguiendo a la garrapata más cercana
pnpm arte                                                      # empaqueta; súbelo con tu dibujo
pnpm arte faltan                                               # qué estados y sucesos no tienen animación
```

Un archivo de `packages/client/src/art/drawings/` por entidad, con todos sus clips; `art/drawing.ts` explica cada campo y `tick.ts` es un ejemplo entero. `pnpm ver` empaqueta antes de mirar, y `pnpm dev` al guardar.

**Cómo debe verse** (forma, colores con significado, movimiento, avisos, tiempos) está en [docs/ARTE.md](docs/ARTE.md): léelo antes de dibujar. Los colores salen de `art/palette.ts`; con otro, `verify` falla.

**Elige su parte (`pack`):** la primera de `PACKS` (`art/drawing.ts`) que se descarga antes de que haga falta (`coming.ts`). `start` retrasa la entrada y solo lleva lo que se ve en el menú o en los primeros segundos. Un clip que solo ocurre más tarde, y una vez cada vez, puede llevar su propio `pack`.

1. **Dibuja** con el pincel (`art/sketch.ts`): bolas, tubos y polígonos que ya salen con volumen y con la luz de la guía. Una función por cuerpo, con la postura como argumento (`tick({ wound: 1 })`), da todos los fotogramas sin que nada cambie de sitio. Lo común a varios dibujos (fuego, trozos que saltan, sombras) está en `art/parts.ts`. También vale el texto, una letra por píxel, o una hoja PNG en la misma carpeta (`{ png: 'tick.png', frames: 6 }`). El resultado no puede depender del reloj ni del azar.
2. **Reparte en capas:** `ground` (sombra, raíces: la noche lo oscurece), `body`, `team` (en grises: toma el color del jugador) y `glow` (ojos, farol: la noche no lo toca). De un jugador, además, `legs`, que siguen andando mientras las manos hacen otra cosa (un cuerpo grande también puede partirse así, para no repetir en el atlas la mitad que no cambia), y `mark`, el sitio de su forma en el sombrero.
3. **Mira la tira** hasta que valga.
4. **Ponlo en la ficha:** `play('tick.walk')`. Un ataque es un solo clip con `impact`, el fotograma del golpe: `toBlow` en el estado que avisa y `fromBlow` en el que empieza al golpear. Un estado cuyo clip ni se repite ni golpea lleva `stays`, o no se verá mientras no llegue su parte. Así el golpe se ve cuando la simulación golpea, dure lo que dure el clip.
5. **Daño, muerte y sucesos:** `clip` en `hurt`, en `death` o en la ficha del suceso. Se reproducen enteros. `clip: null` es que no hace falta ninguno.
6. **Final de una planta:** `endings`, en la ficha del cultivo, dice cómo se ve cosechada, devorada y al despertar. Se dibuja desde el centro de la parcela, 6 px por encima de donde se apoya la planta.
7. **Mira hacia la derecha.** El juego le da la vuelta: anda hacia donde va y, cuando avisa, se gira hacia su víctima (`entities/victim.ts`).
8. **Gesto de un jugador:** `gesture: seen('player.plant')`. `seen` pide tres clips, `plant` (de lado), `plantFront` y `plantBack`, y el juego elige según adonde apunte. Dura lo que dure el clip, y el siguiente gesto lo corta.

Los tiempos van en ticks (33,3 ms). `packed/` son archivos generados: si chocan al rebasar, quédate con cualquiera y ejecuta `pnpm arte`. `verify` falla si no son los que salen de los dibujos.

**Mientras una parte no llega,** el juego enseña de cada entidad su silueta en un solo color, con su sombra, y agachada mientras avisa de un golpe; las luces y los avisos del suelo ya son los suyos. Sale sola del primer fotograma de sus clips que se repiten o golpean, y del `impact` de cada uno (`packed/outlines.json`): mírala con `pnpm ver enemigos --sin-partes`. Lo que se pinta una sola vez al abrir la página (iconos, matas y piedras del caparazón) tiene que ir en `start`, y se pide con `framesOf`, que no admite otra parte. Lo demás se pide en cada cuadro con `assets.clip` y puede no traer ninguna capa: `scripts/late-drawings.test.ts` juega sin cada parte y con ella a medias. Los dibujos de un jefe se sueltan de la memoria cuando queda atrás (`render/behind.ts`).

## Dibujar, iluminar o hacer sonar

El cliente recorre fichas: añadir un clip, una luz o un sonido se hace en la ficha, no en quien la recorre.

| Para cambiar… | Está en `packages/client/src/` |
|---|---|
| Los dibujos y sus atlas, uno por parte | `art/`; cómo llega una parte, `art/packs.ts` |
| En qué orden se descarga lo que no espera nadie, y cuándo se vuelve a pedir | `download.ts` |
| Qué código llega aparte | `code.ts` y `parts/` ([cómo](#código-que-llega-después)) |
| El caparazón, las patas y el terreno mientras no llega el bioma, que pinta el código al empezar | `art/land.ts` |
| El paisaje de un bioma | Su ficha, en `entities/biomes/`; quién lo dibuja, `render/scenery.ts` |
| Cómo se pasa de un bioma a otro | `render/crossing.ts`; cuándo llega y se pinta el siguiente, `render/countries.ts` |
| Parcelas, faroles y paisaje | `entities/land.ts` |
| Qué es un clip y cómo se mueve un cuerpo | `render/clips.ts` |
| La oscuridad y las luces | `render/lights.ts` |
| Las flores de la bestia contenta | `render/blooms.ts`; dónde nacen, `flowering` en `art/land.ts` |
| La salida del pueblo: cómo se apaga todo y el ojo del que sale la tierra nueva | `asleep.ts`, quién está a oscuras y cuánto espera lo que se dice; `render/eye.ts`, que llega con la parte `eye`. Sin ella, un fundido. Míralo con `pnpm ver partida` |
| Cómo anochece y amanece en el camino | `render/twilight.ts` y `entities/twilight.ts`, que llegan con la parte `twilight`; lo que pone cada bioma, `turn` en su ficha. Míralo con `pnpm ver atardecer` y `noche-superada`, con `--bioma` |
| Qué tapa a qué | `render/layers.ts` |
| Partículas y temblor | `render/fx.ts` |
| Qué sonidos hay y qué declara cada uno | `sound/sounds.ts` |
| Los que genera el propio juego | `sound/synth.ts`; los de madera, cuerda y quitina, `sound/wood.ts`; con qué se escriben, `sound/recipe.ts` |
| Cuál suena, cuál se descarta y cuál se corta | `sound/voices.ts` |
| Volúmenes, atenuación y limitador | `sound/mixer.ts` |
| Cuándo suena un estado | `sound/states.ts` |
| El ambiente de cada bioma, que genera el juego | `sound/airs.ts`; cuál y a qué volumen, `ambience` en su ficha |
| La bestia: humores, pasos y reacciones | `entities/beast.ts`. Su cabeza es un solo dibujo al que se le mueven ojo y mandíbula: un gesto nuevo casi no ocupa |
| Lo que se mueve y suena en la interfaz | `entities/screen.ts` |
| El menú: dónde va cada cosa y qué crece alrededor | `menu.ts` y `growth/menu.ts`. Lo que se lee es texto de la página; un botón nuevo dentro de `#play` tiene su tallo sin hacer nada más |
| La sala | `room.ts`, `growth/seats.ts` y `growth/room.css`, que llegan con la parte `room`. Lo que dice, y los resultados, `lobby.ts`. Si no llega en un segundo es una ventana y así se queda: lo nuevo tiene que poder leerse también ahí |
| Historia, controles, volumen, créditos y pausa | `pages.ts` y `growth/pages.css`, que llegan con la parte `pages` y crecen con lo que trae la sala (`grown.ts`). Una página nueva es un `<dialog>` de `index.html`, su línea en `PAGES` y `openDialog`; hasta que llega la parte, es una ventana. Lo que se cuenta, en [docs/HISTORIA.md](docs/HISTORIA.md) |
| La escena que abre el juego | `entrance/`, que llega con su parte: qué pasa en cada segundo, en `script.ts`. Cuándo se cuenta y cómo se salta, en `prologue.ts`. En el build de prueba solo se cuenta con `#escena`; quien abra el de producción como alguien que vuelve usa `comesBack` (`scripts/ver/browser.ts`) |
| Las escenas del final, ganar y perder | `epilogue/`: qué pasa en cada segundo, en `script.ts`. Cuándo se cuentan, en `growth/end.ts`: solo a quien estaba jugando, y si han llegado sus dibujos. La bestia de lado, el paisaje y las bandas de las tres escenas están en `hill/`. Lo prueba `scripts/live/epilogue.ts` |
| La granja del menú: qué hay plantado, quién la cuida y cómo se recoge al zarpar | `render/yard.ts`, que llega con la parte `yard`; sin ella se ve el caparazón vacío |
| Del menú a la partida sin corte | `render/arrival.ts`, lo que se ve al abrir la página o al estar de golpe en otra tierra; `render/descent.ts`, la cámara que baja al zarpar: mientras `view.travels`, no se le dice nada a quien juega. `pnpm ver` empieza a mirar cuando ya han acabado |
| La pantalla del final | El árbol, `growth/ending.ts`; la ventana, `growth/end.ts`; lo que dice, `telling.ts`. Llega con la parte `end`: sin ella, la ventana dice el resultado y deja seguir |
| Raíces, hojas, flores y letras de la interfaz | `growth/`; qué pieza usar y cómo, en [docs/ARTE.md](docs/ARTE.md#la-interfaz) |
| La vida de un jefe y lo que se dice en los bordes mientras hay uno | `reign.ts` y `edges.ts`, que llegan con la parte `bane`: sin ella, o si no cabe, la barra va sobre su cabeza y, sin ella, todo se dice en el centro. La cámara le deja sitio en `render/headroom.ts` |
| Lo que la bestia enseña: qué dice, cuándo y desde cuándo se sabe | `guide/lessons.ts`, con su nombre en `guide/names.ts`. Solo lo que nadie descubriría sin ayuda, en ocho palabras |
| Teclas | `KEYS` en `input.ts`, de donde salen también las pistas |
| El mando | `pad/`, que llega con la parte `gamepad`: qué hace cada botón en la partida, `hands.ts` y `play`, en `start.ts`; cómo se anda por los menús, `menus.ts`; cómo se llama y se dibuja cada uno, `buttons.ts`. Una acción nueva necesita su línea en `NAMES`. Quien escribe el nombre de una tecla en la página lo pide cada vez (`keyName`) y lo pone con `write` (`page.ts`), o con un mando dirá la tecla. Se prueba sin navegador en `packages/client/test/pad-desk.test.ts`; lo que depende de la página de verdad, en `scripts/live/gamepad.ts` |
| Jugar con el dedo | `touch/`, que llega con la parte `touch`: quién lleva cada dedo, `fingers.ts`; los botones, `board.ts`; a quién va un toque, `nearest.ts`; la casilla que abre las cartas, `pick.ts`. Cada botón se pulsa con `pointerup`, no con `click`, que los navegadores solo dan al primer dedo. Nada que se pulse mide menos de 44 px ni cambia de sitio, y lo que se lee entre los dos pulgares va en una línea: lo corto se pide con `inShort` (`input.ts`). Se prueba sin navegador en `packages/client/test/touch-desk.test.ts`, y en `scripts/live/touch.ts` (la sala y los menús, en `touch-room.ts`) lo que depende de la página de verdad, con `page.tap`: `page.click` es un ratón y esconde los botones |

- **Lo que ve un jugador:** nunca menos de 560x300 unidades del mundo (`render/framing.ts`). Un aviso o un ataque desde más lejos puede no verse.
- **La interfaz va en las esquinas,** que es lo que el caparazón deja libre. Si detrás de una parte queda algo con lo que se juega, se ve a través de su fondo (`veil.ts`); lo que hay que leer no se apaga nunca, y `#alarm`, entera, tampoco. Una parte nueva va en una de las dos rejillas de `style.css`, en la lista de `hud.ts`, en `OTHERS`, de `guide/label.ts`, y en `PARTS`, de `scripts/live/screen.ts`.
- **Lo que se puede pulsar en el menú no se mueve** desde que se ve: su sitio no depende de la letra, que puede tardar, ni de un texto que sale después.
- **Por cuadro no se reserva memoria:** ni objetos, ni listas, ni funciones dentro de lo que se llama en cada cuadro.
- `Math.random` está permitido aquí, pero una llamada más o en otro orden cambia las partículas de todas las capturas de `pnpm ver`.

## Código que llega después

El menú solo espera a lo que necesita para verse. Lo demás llega por partes, por el mismo camino que los dibujos:

- **`play`,** todo lo que solo hace falta jugando (`session.ts`, interfaz, red, `Cast`): viaja en cuanto han llegado los dibujos del menú, y sin ella no se juega. Si alguien pulsa antes de que llegue, `start` (`main.ts`) lo dice y entra solo. Al pulsar, si el servidor ya no tiene esta versión, la página se recarga y sigue con lo pedido (`renewal.ts`). Algo nuevo de la partida va aquí, no en `main.ts` ni en `view.ts`.
- **`solo`,** la simulación, para quien juega sin servidor.
- **`outlines`,** las siluetas, y luego **`cards`,** las cartas para elegir, con sus estilos, y **`choices`,** lo que dicen y lo construido.
- **`guide`,** lo que la bestia enseña a quien empieza. Solo se pide si a ese navegador le falta algo por aprender (`learnt.ts`).
- **`gamepad`,** el mando. Solo se pide cuando el navegador anuncia uno, que es al pulsar un botón.
- **`touch`,** los botones de la pantalla. Se pide al abrir la página en un teléfono, o con el primer toque.
- **El resto** (sonido, letras grandes, biomas, lo que rodea a una planta que despierta, el paso, lo que solo tienen los jefes) llega después, y nadie lo espera.

- **Va en una parte** lo que no sale en los primeros segundos y pesa más de 1 kB: un jefe, el pueblo, el final, una escena. También su ficha de `entities/`, si lo que la consulta sabe seguir sin ella.
- **Cómo:** un archivo en `parts/`, con el nombre de su `pack` si tiene dibujos; su nombre y el momento en que se pide, en `coming.ts`; su línea en `CODE` (`code.ts`); qué se hace con ella al llegar, en `session.ts`; y su presupuesto, `part:<nombre>`, en `scripts/medir/budgets.ts`. Apúntala también en lo que esperan `scripts/live/code.ts` y, si trae dibujos, `scripts/live/packs.ts`.
- **Cuándo se pide** lo dice `coming.ts`, también de los dibujos: con el menú, lo que se nota nada más entrar; al entrar en una partida, lo de cualquier día y noche; desde la mitad de cada etapa, el paso y quien espera en él (`waiting`, en `journey.ts`: en la última etapa, también la Reina que vuelve); en el paso, el pueblo. Un jefe nuevo no compila sin su línea en `OF_EACH_BOSS`. Quien juega solo se guarda además todos los archivos al empezar (`reserve.ts`), porque una versión nueva se los quitaría a media travesía; una sala dura lo que su servidor, que los tiene.
- **Quien la usa la tiene en `null` hasta que llega,** y de ella solo importa tipos. Decide qué se ve mientras tanto, porque puede no llegar nunca: sin letras grandes, el aviso dice la palabra; sin biomas, hay pradera. Nada se queda esperando.
- **El build falla** si algo que nombra un archivo de `parts/` llega con el inicio o con otra parte, y dice quién lo ha traído. Nombra ahí también lo que más pese por debajo.
- `scripts/live/entering.ts` prueba lo que ve quien entra antes de que llegue `play`, y `scripts/live/code.ts`, con todas, una que tarda, una que falla y una que ya no está en el servidor. Quien quiera ver cómo llegan abre un build de prueba con `#partes`.

## Añadir un sonido

**Cómo debe sonar** (carácter, niveles, mezcla, avisos, fuentes) está en [docs/SONIDO.md](docs/SONIDO.md): léelo antes.

1. **Nombre:** en `SOUND_NAMES` (`sound/sounds.ts`), si aún no está, y en la ficha de lo que lo hace sonar, en lugar de `'missing'`. Ahí `Sound` explica cada dato: tomas, ganancia, prioridad, voces, tono, distancia y a quién atenúa.
2. **Sonido:** generado, una entrada en `RECIPES` (`sound/synth.ts`), o en un archivo suyo si es de un jefe (`sound/queen.ts`, `sound/rescoldo.ts`), que llega en una parte del código y se genera cuando le toca: cada jefe tiene su momento en `OCCASIONS` y, para que se suelte al dejarlo atrás, en `PASSING` (`sound/occasions.ts`); grabado, en `sound/set/`: su toma dentro de un archivo `.webm` (Opus) y otro `.m4a` (AAC) iguales, sus datos en `manifest.json`, donde `files` dice [en qué momento hace falta](docs/SONIDO.md#descarga-y-memoria), y su autor, origen y licencia en `licencias.csv`. El grabado sustituye al generado del mismo nombre. Un bucle se añade con `pnpm sonidos partir`, que lo corta en partes; necesita `ffmpeg`.
3. **Comprueba:** `pnpm sonidos` dice qué suena con cada cosa que pasa y qué falta; `pnpm sonidos medir`, si algo empieza tarde, satura, salta al repetirse o tapa los avisos; `pnpm sonidos avisos`, si en peleas de verdad se distinguen los que van contra ti (unos 20 s).

- Un sonido grabado no se sube hasta que una persona lo oye y lo aprueba.
- **Un aviso** va en el grupo `warnings`. Solo suena por encima de todo si va contra quien escucha: `threatens`, en la ficha del enemigo, dice en qué estados y hasta qué distancia. Empieza donde va el estado y se corta si el enemigo desaparece.
- Quien pide un sonido no decide si se oye. Pasa dónde ocurre y, si puede morir antes de que acabe, `maker`.
- El azar del sonido es suyo: no uses `Math.random`, que cambiaría las capturas.

## Mirar el juego

```sh
pnpm ver granja --pasos "usar:3 rafaga:12:50"     # animación: 12 fotogramas, uno cada 50 ms, en una imagen
pnpm ver noche-48 --pasos "mover:d:500 captura" --red 120,20
```

Juega un escenario en un navegador real, en un par de segundos, y deja capturas, `estado.json` y registros en `.verify/ver/<escenario>/`. `pnpm ver` sin argumentos lista escenarios, pasos y opciones. El mismo comando da la misma imagen: ejecútalo antes y después de tu cambio y compara.

La línea final de `pnpm ver` dice qué sonó. `estado.json` añade cuándo, con qué ganancia y a qué lado, qué se descartó y por qué, y qué aún no tiene sonido (`sinHacer`); `sonido.wav` es la mezcla entera. Toda animación o efecto nuevo tiene su sonido. Una `rafaga` puede seguir al enemigo o la parcela más cercana: `rafaga:12:50:enemigo`.

**Un cambio que se ve no está terminado hasta que has abierto sus capturas y las has mirado.** Que el comando diga `ok` solo significa que no hubo errores. Para una animación o un efecto, mira una `rafaga`, no una foto suelta.

`etapa` y `etapa-4` enseñan cómo se cruza un paso a la etapa siguiente; `llegada`, `ultima-noche`, `ultima-noche-4`, `reina`, `reina-48`, `reina-vuelve`, `reina-furiosa`, `reina-cae` y `ultimo-amanecer` enseñan el final de la primera etapa; `reina-anida`, `reina-se-rehace` (nadie la ataca), `reina-cortada` (alguien lo hace), `reina-se-rompe`, `reina-embiste` y `reina-choca`, sus otras dos fases; `aurora-falsa`, `ultima-reina`, `ultima-reina-embiste`, `ultima-reina-furiosa` y `ultima-reina-cae`, el final del viaje, casi todos también con `-4`; `final-4` y `final-solo`, la pantalla del final, ganada y perdida; los `rescoldo…`, al jefe del volcán, y los `hambre…`, al de las tierras heladas.

`pnpm trailer todo` vuelve a grabar el tráiler, con su sonido, y lo deja en `.verify/trailer-planos/`. Los planos están en `scripts/trailer/shots.ts`; si un cambio toca lo que sale en uno, `pnpm trailer <plano>` y `pnpm trailer unir` lo rehacen. El vídeo no se sube.

`--guia toda`, o una lista como `--guia feed,plant`, juega como quien aún no ha aprendido eso. Sin ella, la bestia no enseña nada.

`--dedo` es un teléfono, con los botones en la pantalla: mira `--tam 844x390` y `--tam 667x375`. `pnpm dedos --tam 667x375` juega un viaje entero con toques, desde el enlace de una sala hasta el resumen, y deja capturas en `.verify/dedos/`. Va a unas cinco veces el tiempo real y cede el turno cada minuto; `verify` no lo ejecuta.

Si falta la situación que necesitas, añádela a `packages/shared/src/scenarios.ts` (las del paso y la última noche, a `scenarios-pass.ts`; las del Rescoldo, a `scenarios-ember.ts`; las del Hambre Blanca, a `scenarios-hunger.ts`, y las de la pantalla del final, a `scenarios-end.ts`) con su prueba.

## Medir el equilibrio

```sh
pnpm equilibrio                        # todas las estrategias con 1, 2, 3 y 4 jugadores, 15 partidas de cada una; unos 20 s
pnpm equilibrio --contra origin/main   # lo mismo con las reglas de ese commit, y qué cifras cambian; unos 40 s
pnpm equilibrio --estrategias adaptativa,madura --partidas 200   # menos equipos y más partidas: margen más estrecho
pnpm equilibrio --variante "NIGHT.perDay=15|19|23; corn.food=5|6" --dificultad alta --estrategias adaptativa,maiz   # seis juegos de números
pnpm equilibrio --bioma volcan         # las tres etapas en un bioma; con sorteo, como en las partidas
pnpm equilibrio --granero 3 --mirador 1   # con esos niveles desde el principio, como en un viaje posterior
```

- **Lo que aquí pase de un par de minutos va en la CI,** que no ocupa el turno de nadie: `gh workflow run partidas.yml -f rama=<rama> -f orden='equilibrio --dificultad alta --estrategias adaptativa,maiz --partidas 200'`, o `-f orden=objetivos`. Valen todas sus opciones, con comillas dobles dentro si llevan espacios (`--variante "BARN=8; corn.food=5|6"`). Reparte las partidas en trozos de unos diez minutos y los junta: la tabla es la misma que saldría aquí. Las órdenes se turnan siete máquinas trozo a trozo, así que una corta no espera a que acabe una larga. Juega la rama como estaba al lanzarla. Si falta un trozo no hay tabla: `gh run rerun <id> --failed` repite solo ese. Búscala con `gh run list -w partidas.yml`; la tabla está en el resumen y en `gh run download <id> -n partidas`. La rama tiene que estar subida y al día con `main`.
- **Para buscar un número,** `--variante` lo prueba sin tocar tus archivos: `5|6` son dos variantes, y `--variantes` lee un conjunto por línea de un archivo. Sale una línea por conjunto. Una casilla con `=` es la de tus números de ahora: en 40 de sus partidas no cambia nada, y las demás no se han jugado. No lleva ▲ ni `*`; con `--exacto` se juegan todas. El mejor de muchos también tuvo suerte: confírmalo con `--semilla 1`. Con `--partidas 100` basta para descartar números a mano; para elegir uno, 200.
- **Cómo debe ser el viaje entero** (qué parte de las partidas gana cada bot en cada dificultad, y que no dependa del orden de los biomas) está en `scripts/equilibrio/targets.ts`, y `pnpm objetivos` lo mide todo y dice qué no se cumple, o que no hay datos suficientes si a un orden de los biomas llegan menos de 50 partidas (`LEAST`). Aquí tarda alrededor de un cuarto de hora, en tandas de unos dos minutos que sueltan el turno entre una y otra: mejor en la CI. `verify` no lo mira.
- **`AVISO: … juegan partidas idénticas`:** el bot no se adapta o la regla no cuenta. Arréglalo antes de leer la tabla.
- **Si cambias cómo se juega,** pon en el PR lo que dice `--contra origin/main`. Solo señala lo que el azar no explica: compara miles de cifras a la vez y, con un margen del 95%, una de cada veinte saldría por casualidad.
- **Qué mirar:** la primera tabla dice si una regla fija gana a `adaptativa` (▲) y si ignorar la granja (`sinGranja`) pierde (▼); la segunda, qué usa cada estrategia. `todosFuera` y `faltaUno` juegan como `adaptativa` y se desconectan: si `todosFuera` sale peor, irse castiga. `seEsconde` también, pero a propósito y cada noche, y en `parpadea` se esconden todos menos uno durante dos segundos en cada amanecer y anochecer: ninguna de las dos debe ganar más que `adaptativa`. Tampoco `esquivaJefe`, donde se van todos menos uno justo antes de cada jefe y vuelven a los 20 s. En `seQuedaSolo` se van de verdad al llegar la última pelea: dice si quien se queda puede ganarla. En `seQuedaSoloAntes` se van al empezar la tercera etapa: mídelo si cambias una casilla de un solo jugador, porque también es la de quien se queda solo. Tampoco debe ganar más `frena`, que retrasa la llegada, ni `perdona`, que deja enemigos vivos para que no venga la siguiente oleada. `espera` y las cifras `final…` solo cuentan las partidas que llegan al paso. `sinNidos` y `nidosYa` dicen si abrir nidos de día importa; `ocioDeDia` y `ocioDeNoche`, qué parte del tiempo pasa cada uno sin nada que hacer, y `masDeMedia`, qué parte de la partida tuvo la bestia más de la mitad de la comida. `daChile` le da todo el chile, `daMaiz` solo maíz y `sinChile` todo menos chile: dicen si importa qué se le da. `soloArmas` y `soloGranja` eligen siempre mejoras de una clase: ninguna debe ganar más que `adaptativa`. `ignoraReina` no ataca nunca a la Reina, ni siquiera sin querer: no dispara si ella está en medio. `aCiegasReina` tampoco le apunta, pero dispara a los demás aunque le dé a ella: no tiene objetivo. `aguantaReina` hace lo mismo y además vive de dar calabaza a la bestia (su `finale` no debe pasar de tres minutos) y `dejaPlantas` no cosecha la última noche: `ignoraReina` no debe ganar nunca, `aguantaReina` casi nunca, y `dejaPlantas` no más que `adaptativa`; `noDispara` no dispara a nadie mientras haya un jefe, para ver si las plantas le ganan solas; `ignoraPuestas` no abre los nidos que pone la Reina y `noEsquiva` no se aparta cuando embiste; las cifras `reina…` dicen cuánto dura, qué le quita vida y cuántas veces se rehace o la cortan, y las `ultima…`, lo mismo de la que vuelve al final del viaje. `todoAlPueblo` entrega todo lo que puede, `sinPueblo` nada, y `sinParada`, además, pide seguir en cuanto llega; `seQueda` y `seQuedaInquieta` plantan y se quedan allí hasta el final, mientras la bestia vela lo maduro: ninguna debe ganar más que `adaptativa`. `siempreVolcan` y `siempreHielo` votan siempre lo mismo, y solo se distinguen con `--mirador 1`: tampoco. `cantora`, `arriero` y `posada` juegan con quien se hospeda allí; `cantaSiempre` lleva a alguien que canta la noche entera y `cantanTodos`, a todos; `cabrero` y `golosa` van todos como ese, `cabreroSinMas` no los lleva sobre los parásitos, `pastorea` deja despertar las plantas para eso, `comeSiempre` y `noCome` comen en cuanto pueden o nunca, y `posadaLlena` lleva a uno de cada: ninguna debe ganar más. `parteDada` dice qué parte de lo que se gasta de noche es para la bestia y `enLaBoca`, cuánto se deja la pelea para dárselo. Lo mismo con el Rescoldo: `ignoraRescoldo` no debe ganar nunca, `sinFuego` no le dispara chile y tarda más, y sus cifras son las `rescoldo…`. `aLoMismo` juega como gente en su primera partida, que no se reparte nada. `aToques` juega con el dedo y solo da toques, y `conPulgar` apunta con él: el primero no debe ganar más que el segundo, o la ayuda del toque sería demasiada. `sinLlevarMaiz`, `sinLlevarChile` y `sinLlevarCalabaza` llevan la cebolla en su lugar: no son reglas fijas, y se les pide otra cosa (`TRIO`, en `scripts/equilibrio/compare.ts`). La orden falla, fuera del azar, si la media de 1 a 4 jugadores se aparta más de 8 puntos de la de `adaptativa`, si le ganan en tres tamaños de equipo o si en uno le ganan por más de 15; con menos de 200 partidas casi todo cabe en el azar. `noRiega` deja el riego a la bestia, `ahogaJefes` encadena nubes contra un jefe (compárala con `sinLlevarCalabaza`, que lleva lo mismo), `soloLlora` no le hace otra cosa y no debe ganar casi nunca, `lloraAlAnochecer` da todas las cebollas antes de la noche y `lloraSinParar`, una tras otra mientras dura: ninguna debe ganar más que `adaptativa`. Una cifra que es 0 en todas avisa de que ahí la tabla no ve nada.
- **Si añades una regla o un número,** comprueba que alguna cifra se mueve al cambiarlo. Si no, falta una estrategia (`packages/shared/test/strategies.ts`) o una medida (`usage.ts`, en la misma carpeta, y `scripts/equilibrio/metrics.ts`).
- **`--dificultad alta`** es donde se comparan las estrategias: en la normal, casi todas las que cuidan la granja ganan siempre y la tabla no las distingue.
- Falla si una regla fija gana más que `adaptativa` o si `sinGranja` gana, cuando el azar no lo explica. También falla cuando los bots `medio` o `aLoMismo` salen de su banda (`scripts/equilibrio/bands.ts`, una lista para cada dificultad y solo del bosque): describen lo que daba el juego, no lo que debería dar. `verify` solo juega esos, y `medio` con 3 y 4 también en la alta.
- `--hash <uno anterior>` falla si alguna de estas partidas ya no es idéntica. Si cambia, el juego cambió; si no, estas partidas no lo ven: para una reorganización usa `pnpm repetir`.

## Medir el rendimiento y la red

```sh
pnpm medir            # CPU, GPU, dibujo, basura, fugas, descarga y red, cada uno con su presupuesto; unos 4 s
pnpm medir noche-48   # solo lo que cuesta dibujar ese escenario, y qué función y qué archivo dejan la basura
pnpm medir biomas     # lo que cuesta dibujar cada bioma; al pasar a otro, lo que para el juego su llegada, el cuadro más largo y lo que queda del anterior en memoria
pnpm medir red        # compara reglas para la cola de órdenes con la del juego
```

- `verify` ya ejecuta `medir --ci`, que no juzga la GPU. **Si añades arte, luces o efectos,** ejecuta también `pnpm medir` y pon en el PR los tiempos con la tarjeta gráfica que nombra: sin ella no dicen nada.
- Con `?fps` en la dirección, el juego enseña sus fotogramas por segundo.
- Los presupuestos están en `scripts/medir/budgets.ts`. Si uno se queda corto, se discute en el issue.

## Probar la imagen de contenedor

```sh
pnpm imagen    # Docker, un proxy con HTTPS, un navegador que juega, visitas que mienten y las señales que la paran; menos de un minuto
```

- CI la ejecuta aparte de `verify`. **Si tocas `Dockerfile`, `packages/server/src` o las dependencias,** ejecútala antes del PR. La captura queda en `.verify/imagen/`.
- El servidor arranca de sus fuentes, y de lo instalado la imagen solo lleva lo que importa `@ce/server`. Lo que lea en marcha debe estar en las carpetas que copia la segunda parte del `Dockerfile`.
- Nada propio de un alojamiento: lo que cambia de uno a otro es una variable, explicada en [docs/PUBLICAR.md](docs/PUBLICAR.md).

## Medir lo que se ve de noche

```sh
pnpm luz    # enemigos y avisos contra el suelo, también con daltonismo; hormigueo; noche con cuatro juntos; unos 35 s
```

- **Ejecútalo si cambias dibujos, colores o luces** y pon la tabla en el PR. `verify` solo comprueba los avisos, el hormigueo y que siga siendo de noche.
- La luz de cada cosa está en su ficha (`night` aclara la noche; `halo` brilla también de día), y los colores del cielo, en `entities/sky.ts`. Un destello va dentro de `show`, con `fx.flash`.
- Los límites están en `scripts/luz/limits.ts`. Lo que se dibuja en `layers.bodies` recibe la luz solo; di su `tint` en cada cuadro y su altura en `depth` (`render/crowd.ts`).

## Demostrar que el juego no cambió

```sh
pnpm repetir --contra origin/main
```

Para un cambio de estructura. Graba partidas de bots con el código de `origin/main`, las repite con el de tu worktree y, tras cada tick, compara el estado y lo que el cliente lee del snapshot (sus bytes pueden cambiar). Termina con 0 si todo es idéntico; si no, dice el primer tick y los campos que difieren. Rebasa antes, para no comparar cambios ajenos.

`IGUAL` solo vale para lo que esas partidas juegan. Si añades una regla con un caso propio, apúntalo en `packages/shared/test/situations.ts`; si su prueba dice que las partidas ya no llegan a una situación, cambia o añade partidas en `games.ts`.

Si un dato pasa a decirse con otros campos, `IGUAL` se convierte en `INCOMPLETO`: calcula los antiguos en `scripts/repetir/former.ts` para que también se comparen.

Aquí ocupa el turno unos 40 s. En la CI, nada: [así](#en-la-ci-sin-ocupar-el-turno).

## Demostrar que la imagen no cambió

```sh
pnpm ver todos --contra origin/main                # todos los escenarios; minuto y medio si no cambia nada
pnpm ver granja noche-48 --contra origin/main      # solo esos; admite --pasos, --red y --tam
```

Las dos versiones juegan a la vez y se compara cada cuadro, punto por punto, y la interfaz, aparte, tras cada paso. Termina con 0 si todo es idéntico. Si no, dice el primer cuadro distinto, cuántos cambian y si también cambió la partida, y deja ese cuadro en `.verify/ver/contra/<escenario>/distinto.png`: míralo.

- **Si cambias un dibujo a propósito,** pon en el PR qué escenarios salen `DISTINTO` y comprueba que son los que esperabas. Uno de más es un accidente.
- **`IGUAL` solo vale para lo que se ve en esos pasos.** Si lo que tocaste no sale (nadie arde en `noche-48`), elige otro escenario o escribe `--pasos` que lo enseñen. El menú y la sala no se comparan.
- **`en una sola de las dos veces`** no es tu cambio: la tarjeta gráfica pinta a veces algún punto de otra manera, y solo cuenta lo que cambia también al repetir.

### En la CI, sin ocupar el turno

```sh
gh workflow run comparar.yml -f rama=<rama> -f orden='ver todos --contra origin/main'       # unos 8 minutos
gh workflow run comparar.yml -f rama=<rama> -f orden='repetir --contra origin/main'         # unos 3
```

**Si `repetir` da `IGUAL` y no tocas `packages/client` ni un dato de `shared` que solo lea él, `ver todos` no hace falta.** Es lo que más cola ahorra.

**Es lo normal para `todos` y para `repetir`.** Aquí, solo los escenarios que estés arreglando. Seis máquinas se reparten los escenarios, y una juega todas las partidas; el informe, el mismo que saldría aquí, está en el resumen de la ejecución y en `gh run download <id> -n comparar`, con el `distinto.png` de cada escenario que cambia. Búscala con `gh run list -w comparar.yml`.

- **La rama, subida y al día con `main`.** Si no, el informe empieza con un `AVISO` y cuenta también los cambios de otros.
- **Si falta una parte no hay veredicto:** dice qué escenarios faltan y termina en rojo, igual que con un `DISTINTO`. Lee el informe antes de decidir; `gh run rerun <id> --failed` repite solo esa parte.
- **Va de una en una,** en la misma cola que `romper.yml` y aparte de las de `partidas.yml`, para que a una fusión siempre le queden máquinas. `repetir` tiene la suya y solo espera a otro `repetir`. Un escenario distinto se juega dos veces, así que, si cambian todos, tarda cerca del doble.
- **Un escenario que la base no tiene** sale como `NUEVO` y no cuenta.
- **Sin tarjeta gráfica pinta Mesa,** punto por punto igual en las dos versiones. `medir` y `luz` siguen aquí: miden con la tarjeta, y sin ella `luz` da otras cifras.

## Atacar tus propias pruebas

- `pnpm romper`: rompe de una en una las líneas de `packages/*/src` que añades y lista lo que ninguna prueba nota; unos 2 minutos, en los que puedes seguir editando: trabaja en una copia. **Ejecútalo antes de pedir revisión** y, para cada superviviente, escribe la prueba que falta o di en el PR por qué da igual.
- `pnpm romper --supervivientes`: después de escribir esas pruebas. Solo repite lo que nadie notó, lo que quedó sin probar y las líneas nuevas; si únicamente cambiaste pruebas, ejecuta solo esas.
- `gh workflow run romper.yml -f rama=<rama>`: lo mismo en seis máquinas de la CI, cuando no cabe aquí (si tocas `shared`, solo la pasada sin romper nada ya tarda más de un minuto). Se lanza a mano y va de una en una, en la misma cola que `comparar.yml`. El resumen de la ejecución trae los supervivientes; con su `romper.json` en `.verify/`, sigue `--supervivientes`. La rama tiene que estar al día con `main`.
- `scripts/ver/live.ts`: servidor, red y navegador reales para una prueba: cortar o enmudecer la red, recargar, duplicar la pestaña o dormir el equipo. Mira cómo lo usa `scripts/live/session.ts`.

## Flujo

`main` es la única rama larga y siempre se puede jugar. Cada ticket lleva su rama, su worktree y su PR con `Closes #N`; se fusiona con CI en verde y revisión.

Todos los worktrees comparten `origin/main`, y el `fetch` de otro agente lo mueve en mitad de tu trabajo. Para rebasar o juntar commits, fija antes el commit: `git fetch && BASE=$(git rev-parse origin/main)`, y usa `$BASE` en cada paso.

Al hacer `git push`, un hook rechaza la rama si tiene el rebase abierto, commits `wip` o `fixup!`, o archivos que devuelven `main` a como estaba. Si deshaces algo a propósito, dilo en el commit con la palabra `revert`. Nunca hace falta `--no-verify`: si el hook se equivoca, es un fallo de `scripts/push.ts`.

`pnpm dev` usa puertos propios de cada worktree: abre la dirección que imprime, no una fija.

## Límites de esta máquina

La comparten varios agentes y `/tmp` es memoria RAM.

- Vitest siempre con `--maxWorkers=2`, y una sola tarea pesada a la vez (pruebas, tipos, build).
- Las órdenes pesadas de `package.json` se turnan solas entre worktrees: quien espera lo dice, y la espera no cuenta en su tiempo. Dale a la tuya margen para esperar. Una orden pesada nueva empieza por `sh scripts/turn.sh`.
- Worktrees, clones, `node_modules` y builds van en disco, bajo `~/.cache/claude-scratch/`. En `/tmp`, solo archivos pequeños.
- Los archivos sueltos (cuerpos de PR, capturas, registros) van en `.verify/` de tu worktree. Las carpetas temporales de la sesión se comparten entre agentes, y uno ya publicó el texto de otro.

## Material de fuera

- El repositorio es público: subir un archivo es redistribuirlo. Solo entra lo que su licencia permita redistribuir, con autor, origen y licencia registrados. Nada generado por IA de terceros ni de origen dudoso.
- Antes de la primera petición automática a un sitio, lee su `robots.txt` y sus condiciones. Si no las permite, apunta el enlace para que una persona lo baje.
- Ante un límite de peticiones (429), el script para. Ningún bucle reintenta sin tope.
