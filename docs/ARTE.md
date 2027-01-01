# Guía de arte: «Linterna y savia»

Volumen redondo, contorno violeta y luz cálida contra una noche azul. El propietario eligió este estilo el 27 de diciembre de 2026.

Esta guía dice **cómo debe verse**. Cómo se escribe un clip está en [AGENTS.md](../AGENTS.md#dibujar-un-clip); qué falta por dibujar, en `pnpm arte faltan`. Si un tiempo de aquí no coincide con la simulación, manda la simulación.

## Paleta

Está en [`art/palette.ts`](../packages/client/src/art/palette.ts) y es la única lista. Un dibujo con otro color no pasa `pnpm verify`, salvo los marcados `provisional`.

- **Cada material es una rampa** de sombra a luz que gira de tono: la sombra tira a violeta y la luz a amarillo. Nunca se oscurece con negro ni se aclara con blanco.
- **Un volumen usa de 3 a 5 pasos** de su rampa. El más claro, solo en el brillo.
- **El color de día es el techo.** La luz nocturna solo oscurece ([reglas](arte/luz-nocturna.md#reglas-para-el-arte)): dibuja todo como se ve bien iluminado y no pintes luz ni halos.
- **Lo que debe verse a oscuras** (ojos, farol, llama) va en la capa `glow`. Lo pegado al suelo, en `ground`.
- **Un color nuevo** se añade a la paleta explicando en el PR por qué no sirve ninguno.

Un bioma cambia el paisaje, el tiempo que hace, la luz y lo que se posa sobre el caparazón y la bestia (nieve, hollín, flores). Personajes, cultivos y parásitos conservan su rampa, para no tener que reaprender nada. [Cómo se hace uno](#biomas).

## Forma

- **Contorno exterior de 1 px** en tinta (`INK`). Dentro no hay líneas: las partes se separan con la rampa, o con 1 px de tinta donde una tapa a otra. Sin contorno doble ni negro puro.
- **Luz de día desde arriba a la izquierda.** Una sola sombra elíptica (`SHADOW`) por cuerpo. Al voltear un dibujo la luz se voltea con él: se acepta.
- **Un píxel del dibujo es un píxel del mundo.** No se escala ni se gira: aplastar, estirar e inclinar se dibuja. Solo giran o encogen las partículas de hasta 4 px.
- **La silueta basta.** Rellena de un solo color, la figura y lo que está haciendo deben reconocerse.
- **Sin tramas finas de puntos en el suelo:** se confunden con las de la luz.

| Clase | Alto visible | Silueta |
|---|---|---|
| Jugador | 22-24 px | Sombrero de ala ancha y bufanda: nadie más tiene las dos cosas |
| Parásito pequeño | 12-18 px | Horizontal, con patas o alas hacia fuera |
| Planta despierta | 24-34 px | Vertical y erguida, con una corona de hojas propia |
| Planta pesada | 32-40 px | Más ancha que un jugador |
| Jefe | 80-112 px | Al menos cuatro jugadores |
| Cultivo | hasta 30 px | Cada fase cambia la silueta, no solo el tamaño |
| Botín | 10-12 px | Contorno claro, bote y destello |

## Familias

Se distinguen de un vistazo, también 48 a la vez. En las maquetas, las langostas verdes desaparecían en la hierba y las avispas amarillas se confundían con el maíz.

1. **Parásito:** frío y violeta. Nunca verde ni amarillo.
2. **Planta despierta:** cálida, con hojas verdes.
3. **Jugador:** filo claro de 1 px con el color de su equipo.
4. **Botín:** contorno claro (`SIGNS.loot`) y movimiento propio.

## Colores con significado

Están en `SIGNS` y no se usan para nada más.

| Significa | Color |
|---|---|
| Peligro: avisos y disparos enemigos | `danger` y `dangerEdge`, siempre juntos: con protanopia el rojo solo se pierde en la hierba |
| Se puede recoger | `loot` |
| Acaba de recibir un golpe | `flash`, en todo el cuerpo |
| Ojos de quien ataca | `eye` y `plantEye`; `spark` cuando el golpe está a punto de caer |

**Jugadores,** en este orden: celeste `#86c8ff`, oro `#f6c85a`, blanco `#ffffff` y azul `#2f4fa8`. El azul oscuro va el último porque es el que menos se ve de noche. En el peor par y con el peor daltonismo quedan a ΔE 34; dos de los de antes eran casi iguales. Además, cada uno lleva una forma en el sombrero, en el suelo y en la lista del equipo: círculo, triángulo, cuadrado y rombo.

## Movimiento

**Toda acción tiene cuatro partes:**

1. **Anticipación.** El cuerpo va en sentido contrario y se carga: se agacha, se hincha, se echa atrás. Se frena al llegar y aguanta la pose; ahí es donde el jugador lee el aviso.
2. **Golpe.** De la pose cargada a la extendida en un fotograma, sin intermedios. Es la silueta más exagerada del clip.
3. **Continuación.** El cuerpo se pasa del sitio, y lo que cuelga (hojas, patas, barbas) llega uno o dos fotogramas después.
4. **Recuperación.** Vuelve frenando a la pose de la que salió, para enlazar con el clip siguiente sin salto.

**Y además:**

- **El peso manda:** al apoyar, el cuerpo baja. Los pies apoyados no patinan y la sombra encoge si el cuerpo sube.
- **Nada se mueve a la vez.** Las patas van desfasadas; lo blando sigue a lo duro.
- **Conserva el volumen.** Lo que se aplasta se ensancha.
- **Pocos fotogramas, bien repartidos.** Los justos para que se entienda, con duraciones distintas: largas en las poses, cortas en el golpe. Si quitar uno no se nota, sobra.
- **Un bucle no tiene costura** ni un fotograma que destaque.

## Avisos de ataque

- **El aviso empieza con el estado que avisa y dura lo que diga la simulación.** El golpe se ancla a ella con `toBlow` y `fromBlow`, nunca al reloj del clip.
- **Mínimo, 400 ms.** Quien juega ya pierde unos 100, porque ve a los enemigos con ese retraso.
- **Cada enemigo avisa con un gesto propio** que se reconoce por la silueta.
- **En el suelo:** el borde fijo es hasta dónde llega el golpe, y no crece ni se mueve. Rojo por dentro y línea clara de 3 px por fuera; nada queda fuera del alcance real.
- **El disparo del jugador sale en el fotograma 0.** Anticiparlo se sentiría como retraso: la preparación se dibuja al recargar.

## Efectos

- **Tres tiempos:** destello claro (1-2 fotogramas), forma llena y restos que se rompen en trozos cada vez menores. No se desvanecen con transparencia.
- **Tres colores como mucho,** de la rampa de lo que los causa. El destello puede ser `flash` o `spark`.
- **Tamaño según importancia:** un golpe normal ocupa hasta 16 px y 130 ms. Solo la bomba, el golpe sísmico, los jefes y una planta que despierta o se salva en el último momento pasan de 48 px.
- **No tapan** el aviso ni la silueta de quien ataca.
- **Temblor de cámara:** 1 px al herir y 3 px como máximo. Con movimiento reducido no hay temblor, destellos ni parpadeo; quedan los avisos y los estados.

## Tiempos

Un tick son 33,3 ms. Los fotogramas son una referencia, no una cuota.

### Todos los enemigos

| Momento | Dura | Fotogramas | Qué se ve |
|---|---|---|---|
| Nacer | 300-600 ms | 4-6 | Trepa por el borde o sale de la tierra, con trozos que saltan. Si ya hace otra cosa, se corta |
| Andar | bucle | 4-6 | Entre 8 y 12 por segundo, según el peso |
| Recibir un golpe | 100-130 ms | 2-3 | Destello y chispa; se dibuja encima y no tapa el aviso |
| Arder | bucle | 4 | Llama encima, unos 12 por segundo. La quemadura dura 2 s |
| Morir | 300-430 ms | 4-6 | Destello, se deforma, se rompe en trozos reconocibles que caen |

### Ataques

| Enemigo | Avisa | Después | Gesto |
|---|---|---|---|
| Garrapata | 400 ms | 300 ms | Se encoge, alza las patas y se lanza a morder |
| Avispa | 400 ms | 300 ms | Curva el abdomen hacia delante y escupe |
| Langosta | 400 ms, y come 1600 ms | 300 ms | Mastica en bucle; salta al andar |
| Maíz despierto | 400 ms | 300 ms | Hincha los carrillos, dispara y retrocede |
| Chile despierto | 533 ms | 467 ms de carrera | Baja los cuernos, escarba y embiste |
| Calabaza despierta | 800 ms | 300 ms | Alza los puños y los descarga; radio 46 |
| Cebolla despierta | 733 ms | 2,5 s de charco | Se encierra en sus capas y revienta a llorar; radio 40 |
| Planta que va sola al corazón | 400 ms | sin estado propio | Muerde: otro gesto que el de su ataque |

### Cultivos

| Momento | Fotogramas | Qué se ve |
|---|---|---|
| Semilla, brote, mata | 2-4 por fase, bucle lento | Cada fase se mece según su altura |
| Madura | 4 a unos 4 por segundo | Se mece y da un destello: está lista |
| Inquieta | Bucles de 4 y un gesto final | [Una escena que va a más](#la-planta-que-va-a-despertar). Dura 6 s, o 9 con Paciencia |
| Despertar | 6 | La tierra revienta, con un anillo en el suelo, y sale el cuerpo |
| Cosechada, devorada, perdida | 4-6 | Tirón y hojas al aire, bocados, o se marchita |
| Botín | 4, bucle | Bota y destella; los últimos 5 s parpadea más deprisa |
| Lo que deja un jefe | 5, una vez | El mismo fruto, quieto, y una corona de hierba y flores (`wreath`) que se abre al caer: no tiene prisa |

### La planta que va a despertar

Todo va por lo que le queda, no por lo que lleva: así Paciencia solo alarga el principio.

| Le quedan | Clip | Qué hace |
|---|---|---|
| Más de 4,1 s | `restless` | Tiembla y abre los ojos |
| De 4,1 a 2,2 s | `rises` | Se levanta sobre la tierra que empuja |
| De 2,2 a 0,7 s | `bursts` | Raíces fuera, y lo suyo: el maíz salta, el chile arde, la calabaza se enciende y la cebolla solloza |
| Los últimos 0,7 s | `gathers` | Se encoge y toma aire. La luz y la onda vuelven a ella, y nada más se mueve |

- **La tierra late** (`BEATS`), cada vez más deprisa. Cada latido es a la vez una onda, un golpe de luz y un salto de la flor y, desde que se levanta, un sonido.
- **La flor cuenta los segundos:** un pétalo es uno. En el centro, la cara del cultivo, dormida, entornada o despierta. Se ve siempre; fuera de la pantalla se queda en el borde con una flecha, una por bancal. Si tiene detrás a alguien, en pie o caído, o a un enemigo, se aclara para que se le vea.
- **La primera en despertar manda.** Solo ella tiene ondas, raíces hacia el corazón y flor de color; las demás alumbran menos. Deja de mandar cuando otra le gana por más de 0,33 s, no antes: si no, dos a la vez se quitarían el sitio en cada cuadro.
- **No usa el rojo de peligro,** ni un borde fijo en el suelo: la onda es fina y se mueve, y no hace daño. Las raíces van por debajo de los aros de los golpes.
- **Con movimiento reducido** no hay ondas, saltos ni pétalos que caen, ni destello o anillo al despertar o salvarla. Grietas, raíces, pétalos y cara dicen lo mismo.
- **Salvarla** la cierra con hojas (`saved`). En los últimos 1,8 s se abre una flor de oro (`justInTime`), y quien la salvó lee «¡Justo a tiempo!», que sale del suelo (`cheer`). La cosecha se ve al pulsar; esto, cuando el servidor lo confirma.
- **Al acabar la partida** desaparece todo: ya no hay nada que salvar.

### Jugador

| Momento | Fotogramas | Límite de la simulación |
|---|---|---|
| Andar | 6 por dirección, unos 10 por segundo | Pisada en dos de ellos |
| Honda | 3-4 | Dispara cada 267 ms |
| Usar un cultivo | 4-5 | Cada 500 ms |
| Esquivar | 4 | 200 ms |
| Plantar, regar, cosechar, alimentar | 4-5 | 200 ms entre dos acciones |
| Recibir un golpe | 3 | 400 ms sin poder recibir otro |
| Caer, levantarse | 4 | Levantar a otro tarda 2,5 s; solo, 9 s |

### La Reina del nido

Lleva puesto su nido como un vestido de papel, y en cada boca asoman ojos. Lo que hace se lee en tres sitios a la vez: las cuchillas, la inclinación del cuerpo y la luz de dentro del vestido.

| Momento | Dura | Qué se ve |
|---|---|---|
| Subir | 3,3 s | Una cuchilla en el borde, la otra, la corona, los ojos que se abren, y todo su peso que cae |
| Andar | 1,07 s la vuelta | El peso cae dos veces, y el bajo del vestido llega después |
| Comer y tragar | 2,4 s y 0,7 s | Clava las cuchillas y da cinco bocados; el trago verde le baja por el cuerpo y sale por las bocas |
| Perder el bocado | 1,2 s | Se va hacia atrás con las cuchillas flojas y los ojos cerrados |
| Avisar y golpear | 1 s y 0,5 s | Se yergue con las cuchillas en alto y las bocas se encienden; las clava una a cada lado |
| Morder el corazón | 0,8 s | Lo sujeta con las cuchillas, echa atrás el cuello y abre la mandíbula. No las levanta: ese es el golpe |
| Esconderse | 1,2 s | Golpea el caparazón y se hunde en él, con los ojos lo último |
| Volver | 1,2 s antes de subir | Llama tres veces desde abajo, y la tierra se abre donde va a salir |
| Poner un nido | 1,6 s | Se agacha y aprieta, y el vestido se enciende por abajo. El nido late cada vez más deprisa durante 8 s |
| Romperse el vestido | 2,2 s | Se hincha con la luz de dentro, revienta en papeles y queda ella, flaca y de pie |
| Embestir | 1 s de aviso | Baja los cuernos y rasca el suelo. Su camino se llena en rojo desde ella hasta donde va, y sale cuando está lleno |
| Clavarse | 2,4 s | Los cuernos en el suelo, tira para sacarlos y las patas le resbalan |
| Huir del bosque | 2,8 s | Se le parte un cuerno, se vuelve a mirar y cae por el borde |
| Morir, al final del viaje | 4 s, y lo que queda | Se agrieta con la luz que tenía dentro y se deshace en pétalos que se lleva el viento. Donde cae nacen flores alrededor de su corona |

- **Lo que se ve es lo que se golpea:** un disparo que va hacia ella le da también en el cuerpo y la cabeza, no solo en los pies (`tall`, en su definición).
- **Quien está detrás se ve a través de ella,** sea quien juega en esa pantalla o alguien de su equipo.
- **El camino de la embestida es del suelo** (`render/lane.ts`): la oscuridad no lo toca y va por debajo de todos.
- **La que vuelve es otro dibujo, no el mismo más grande:** 1,41 veces, con el cuerno roto y más luz. Ampliar los píxeles habría dado un tamaño que no tiene nadie más.
- **Lo que trae el final del viaje se descarga al acercarse el paso** (`coming.ts`), y lo de un jefe que queda atrás se suelta de la memoria (`render/behind.ts`).
- **Su muerte trae el sol.** Mientras la luz le sale de dentro no se escribe nada, y la cámara la mira a ella antes que al sol.

### El Rescoldo

Un coloso de escoria con un horno dentro. En qué fase está se sabe de lejos por el color: la costra es ceniza clara, sin ella es basalto oscuro con las grietas llenas de lava, y al final se le ve el corazón. La cara es una ranura negra con dos ojos en las tres.

| Momento | Dura | Qué se ve |
|---|---|---|
| Subir | 3,3 s | Las chimeneas, los ojos, los hombros, y el martillo en alto mientras echa lava |
| Andar | 1,2 s la vuelta | Dos pisadas; arrastra el puño, y el humo se queda atrás. Sin costra, lo que late en las grietas le baja hacia los puños |
| Avisar y golpear | 1 s y 1 s | El martillo sobre la cabeza y los ojos blancos; tiembla, se encoge y su luz late cada vez más deprisa. Cae con una estela, el suelo se abre en grietas encendidas que se apagan en 1,5 s, saltan piedras y el cuerpo rebota; el polvo marca hasta dónde llega |
| Al rojo | 4 s | Entero naranja, encogido, con las chimeneas ardiendo |
| Perder una placa o la costra | 1,4 s y 2 s | Se va hacia atrás entre los trozos que saltan; si era la costra, ruge |
| Llamar a la lava | 1,4 s y 2,4 s | Clava el puño, levanta la garra y las chimeneas revientan |
| La lava | 3 s, 4 s y 1 s | La línea dice desde el principio hasta dónde llegará; las placas se levantan desde el centro, con más luz cada vez. Al enfriarse se cierran |
| Los tres golpes | 1 s, 0,7 s y 0,7 s | Martillo, garra y martillo |
| Avivarse | 1,2 s | Se sopla el corazón, que crece |
| Caer | 3,8 s | Un destello; se apaga de los pies a la cabeza con la garra aún hacia el corazón; la estatua se desmorona, y entre las piedras brotan flores |

- **La segunda fase y la tercera tienen los mismos cuerpos.** Las grietas, el horno y el corazón van en la capa que brilla, y el humo, en otra detrás (`legs`): por eso caben tantos fotogramas en dos partes de menos de 100 kB, `ember` (la costra, la lava y el final) y `molten` (lo demás).
- **El fuego está donde importa.** Tienen grietas anchas y encendidas el puño con el que golpea, la boca y el pecho, más cuanto más cerca del horno; en lo demás, la junta entre dos piedras es oscura. Con la misma red por todo el cuerpo, de noche no se distinguían los brazos de la espalda. Con el corazón al aire, el amarillo más claro es solo suyo.
- **Nunca está quieto, y no cuesta fotogramas.** Un clip suyo aguanta la misma postura un segundo o más; respirar, latir, temblar, encogerse antes del golpe y rebotar después lo pone el código (`vigour`, en su ficha, y `render/boss.ts`), con las gotas, las chispas y el humo. Quien pide menos movimiento no lo ve temblar.
- **La piedra no se mueve bajo sus grietas:** cada roca lleva las suyas (`art/rock.ts`), y andan y giran con ella.

### El Hambre Blanca

Un ciervo de noche y huesos, con las astas de hielo y la melena de nieve. Detrás de las costillas guarda, dorado, el último verano que se comió: es lo que más brilla cuando se le puede hacer más daño. En la segunda fase es un remolino del que salen las astas, los ojos y medio cuerpo; en la tercera ya no tiene melena, y va con las costillas abiertas.

| Momento | Dura | Qué se ve |
|---|---|---|
| Subir | 3,3 s | Un remolino cruza el borde, se le abren los ojos y le salen las astas; luego está entera, y llama al invierno |
| Andar | 1,2 s la vuelta | Dos pisadas que dejan una estrella de escarcha; la melena va detrás, con el viento |
| Helar un bancal | 1,9 s y 0,9 s | Echa la cabeza atrás y la melena se le va hacia la boca; el suelo del bancal se blanquea desde el borde. Al soltarlo, agacha la cabeza y salen los cristales |
| Atragantarse | 1,5 s | De rodillas, con la melena caída y el oro al aire |
| Avisar y golpear | 1 s y 0,8 s | Se yergue sobre las patas de atrás con las astas encendidas; cae, el hielo se raja y se levanta un cerco de cuchillas donde llega el golpe |
| Morder el corazón | 1 s y 0,8 s | Echa atrás el cuello y abre la boca |
| Hacerse nieve | 2 s | Aúlla, y el viento se la lleva de las pezuñas a las astas |
| Golpear desde la nieve | 1,1 s y 0,8 s | Salen los ojos, las astas y el pecho; cae sobre quien sigue, o muerde |
| Descubierta | 3,4 s | La nieve se le cae de golpe; intenta levantarse y no puede |
| Aspirar el almacén | 1,8 s y 1 s | Le entran granos dorados por la boca, le bajan por el cuello y se le encienden dentro |
| Caer | 3,9 s | El verano crece dentro de ella; el cuerpo se deshiela y corre por el suelo. Las astas quedan de pie en el agua, se vuelven madera y florecen, con hierba alrededor |

- **Es oscura para que se la vea de día.** Lo blanco de encima no se distingue de la nieve: la forma la dan el cuerpo de noche, la línea de tinta y la sombra azul de cada mechón. La mitad de los copos que suelta también son oscuros.
- **El oro se tapa y se destapa,** y no cambia de sitio: con la melena puesta apenas asoma. Nada más en ella es amarillo salvo los ojos.
- **Tres partes de menos de 100 kB:** `hunger` (la primera fase y el hielo), `blizzard` (subir y la nieve) y `famine` (la última fase y el final).
- **Lo que más pesa son los copos sueltos,** porque cada fotograma los tiene en otro sitio. En el dibujo hay pocos; los demás son partículas.
- **El amanecer se anuncia cuando ya ha florecido** (`quiet`, en su ficha): el cartel tapaba el final.

Un jefe avisa de 800 a 1200 ms, y con un gesto distinto para cada golpe.

## El anochecer y el amanecer

Son los dos momentos del camino en que cambia la luz, y se ven venir. No cambian ninguna regla ni quitan el control.

- **Una sola idea:** una línea que cruza el caparazón de la cabeza a la cola. Al anochecer detrás de ella queda la noche; al amanecer, el día. De ella salen los faroles, las flores y el cartel del día nuevo.
- **El sol tiene sitio:** se pone por la cola y sale por la cabeza. Las sombras largas dicen por dónde está. Si la bestia llega al paso con la última luz, se van en medio segundo, no de golpe.
- **El borde de la noche es brasa,** de naranja a morado, y nunca rojo puro: en el suelo, ese rojo es un golpe que va a caer.
- **Quien queda al amanecer sigue ahí.** La luz le arranca un jirón y le deja la sombra larga, para que se vea. Deshacerse, solo en el paso.
- **Las flores del alba son dientes de león,** altos y de color marfil, que sueltan sus semillas y se van. Las flores bajas y de colores dicen que la bestia está contenta.
- **Los ojos de fuera** son tres pares como mucho y nunca están sobre el caparazón.
- **Cada bioma** dice en `turn` el color del sol bajo y una idea suya: en el hielo la noche trae la aurora, alrededor del caparazón y nunca sobre él, porque ahí escondía a quien llega a las personas con daltonismo; en el volcán la ceniza prende al anochecer y se apaga al amanecer.
- **Con movimiento reducido** no cruza ninguna línea ni hay sombras largas, flores, ojos ni chispas: cambia la luz, y la bestia hace sus gestos, como siempre. `pnpm luz` mide un aviso mientras pasa la línea, y a los enemigos que quedan al amanecer.

## Biomas

Un bioma son tres archivos con su nombre, su ambiente y su línea en cada registro. El motor (`render/`) no nombra a ninguno.

| Archivo de `packages/client/src/` | Qué dice |
|---|---|
| `art/biomes/<bioma>.ts` | Cómo es cada punto del suelo, del caparazón, de sus costados, de las patas y de la cola. Se pinta en otro hilo cuando la bestia va a andar por allí |
| `art/drawings/<bioma>.ts` | Árboles, rocas, animales, copos y huellas: su parte de los dibujos (`BIOME_PACKS`) |
| `entities/biomes/<bioma>.ts` | La **ficha**: qué hay en el paisaje y cuánto, qué vuela, qué se mueve en el agua y en el suelo, qué luz hay a cada hora y en la última noche (`last`), qué deja cada pisada y qué se oye |
| `sound/airs.ts` | Su [ambiente](SONIDO.md#el-ambiente-de-cada-bioma), que genera el juego |

- **Lo que se queda quieto va en el suelo pintado,** y no cuesta nada al dibujar. Lo que se mueve en él son cuatro funciones cortas en GLSL (`Surfaces`): añadir otra capa a la escena cuesta una llamada de dibujo, y quedan dos.
- **La luz de la noche** (`sky`) la decide `pnpm luz <bioma>`: las brasas y la aurora son bonitas hasta que no se ve la garrapata.
- **De noche vuela menos sobre el caparazón,** que es donde se pelea.
- **Quien pide menos movimiento** lo ve todo casi quieto y solo nota pasar el terreno. En GLSL, `uTime` ya vale 0 para él; lo que corra más que el terreno (`uScroll`) se frena con `uWind`.
- **Un suelo claro** (`bright`) pone a los jugadores una línea de tinta alrededor de su color mientras es de día.
- **Míralo** de día, al anochecer y de noche con `pnpm ver granja --bioma hielo`, y el paso con `--pasos "bioma:volcan rafaga:12:1500:todo"`. Jugando, `pnpm dev` y `?bioma=bosque,hielo&cada=40` en la dirección, solo.
- **Mide** con `pnpm medir biomas` y `pnpm luz <bioma>`.

## La interfaz

Todo lo que se lee en pantalla sale de la bestia: raíces, hojas, flores y letras de madera. Las piezas están en `packages/client/src/growth/` y sirven también para el menú, la sala y el final.

| Pieza | Para qué |
|---|---|
| `Growth` (`brush.ts`) | El pincel: raíces, hojas, flores y puntos. Cada píxel sabe cuándo sale, así que crecer es copiar los que ya tocan |
| `carve` (`letters.ts`) | Una palabra de madera, a cualquier tamaño. Mayúsculas, números y ¡! |
| `Living` y `still` (`living.ts`) | Un lienzo de la página que crece o se retira, y uno que ya está entero |
| `journey` y `JourneyMap` (`journey.ts`, `map.ts`) | El mapa del viaje: las tierras, quien guarda cada paso, los pueblos y dónde va la bestia. Una tierra nueva necesita ahí su suelo, su paisaje y su jefe |
| `treeOf` y `Ending` (`ending.ts`, `end.ts`) | El árbol del final del viaje: una rama por tierra y un brote por día, con más flores cuanto más se cosechó y seco si costó mucha vida. Lo que se dice a su lado está en `telling.ts` |
| `pieces.ts` | Los colores de cada cosa y la hoja sobre la que se escribe (`--leaf`, `--leaf-lit`, `--leaf-red`) |
| `MenuRoots` (`menu.ts`) | La raíz del menú, de la que cuelga cada opción. Nace fina de las raíces del corazón, que se ve entero, y pasa entre los sitios de los jugadores. `menu.ts`, fuera de `growth/`, mide dónde está lo escrito y la vuelve a dibujar cuando cambia la ventana o la lista de pueblos. La sala usa la misma. Al pasar a otra pantalla, vuelve al corazón por delante de lo que viene (`withdraw`, en `living.ts`) |
| `Grown` (`grown.ts`, fuera de `growth/`) | Un diálogo tan grande como la ventana, con la raíz, su nombre en madera y lo que cuelga de ella: la sala, la historia, los controles, el volumen, los créditos y la pausa. En una partida la raíz sale del borde (`edge.ts`) y se queda corta, para que se siga viendo |
| `Seats` (`seats.ts`) | Los sitios de la sala: una flor del color de cada jugador, con su granjero dentro, y un capullo donde no hay nadie |
| `Bane` (`bane.ts`) | La vida de un jefe: una raíz con espinas que cuelga de arriba. Los colores de cada uno y sus dos marcas, en `entities/banes.ts` |
| `scatter` (`bits.ts`) | Pétalos y migas que caen de algo. Se declara en `SCREEN_CARDS`, con `bits` |

- **Lo que se lee es texto de la página,** nunca un dibujo. Un lienzo es adorno, y lo que dice en grande `#title` lo dice también `#banner` a quien escucha.
- **Se pinta cuando cambia algo,** no en cada cuadro. Lo que se mueve siempre (la savia, el latido) lo mueve `style.css`, solo con `transform`.
- **Cuánto queda no lo dice el color:** la parte seca de una raíz es más delgada, y una hoja que falta ya no está. Con cualquier golpe cae algo: la última hoja se marchita antes de caer.
- **Las flores de la interfaz no tienen cara.** La flor con cara es la de una planta que va a despertar.
- **Las letras grandes son para los momentos:** la noche, el día, el bioma, el paso, la última noche y el amanecer. Lo que pasa en plena pelea va en texto, y lo que explica algo, en una hoja. No llevan sombra de fondo, porque detrás se pelea, y donde no se leerían (`carve` devuelve `null`) lo dice el aviso.
- **En el centro solo se dice una cosa a la vez** (`saying.ts`): las letras grandes con su línea, un aviso o el mapa. Nada entra hasta que se ha ido lo anterior. Las letras grandes se ven al menos 2,4 s, y de varios avisos que esperan solo se dice el último. Un peligro (el quinto dato de `News`) no espera a nadie: quita lo que haya. Lo que va al corazón no pasa por ahí: lo dice `#alarm`, que tiene su sitio y no se calla nunca.
- **Con un jefe delante, el centro es suyo.** Su vida baja de arriba cuando se ha ido su nombre, y la cámara sube poco a poco para que la cabeza quede por debajo. Si aun así la tapa, o tapa a alguien, la raíz se aclara. Solo lleva marca donde el jefe cambia, y lo que quita un golpe grande se ve en crema, encogiéndose hacia lo que queda; los pequeños y seguidos, no, porque parpadearía. Al caer florece.
- **Por dónde vienen los siguientes lo dice una hoja roja en ese borde** (`edges.ts`), que no tapa nada que haya que leer y deja ver lo que llega por debajo. Los consejos y los avisos, mientras tanto, van al pie.
- **El mapa del viaje sale después** de las letras de cada tierra y del pueblo, sobre una hoja, y se va solo. Un aviso espera a que la bestia llegue a su sitio en él; un peligro, una alarma o la pausa lo quitan en el acto. A la salida del pueblo, todo lo del centro desaparece a oscuras: a la tierra nueva no llega nada de la de antes. Mientras alguien entrega algo en el pueblo no sale: taparía la obra. Se ve a través de él a quien esté detrás y lo que va a despertar.
- **El final se gana de día y se pierde de noche.** Ganar es luz que aplana la granja y texto en tinta, sin sombras. Sale en el orden del viaje, en unos 4 s, y lo último es siempre algo vivo: la flor de la copa, con la última Reina, o un brote verde donde se paró. Una tecla o un clic lo completan y no hacen nada más: quien sigue pulsando las de jugar no ha elegido nada, así que los botones brotan, y responden, un segundo después de la última. No hay reproches ni clasificación.
- **Detrás del menú hay una granja viva** (`Yard`, en `render/yard.ts`): plantas de todas las edades, alguien que las riega y las recoge, y los faroles. Nunca despierta nada ni hay enemigos. Al zarpar se recoge planta a planta, y donde la partida ya tiene algo en una parcela se ve lo de la partida desde el primer cuadro.
- **Nada se corta en seco.** De una pantalla a otra se pasa por algo de la bestia: la raíz que vuelve al corazón, el ojo que se abre al salir del pueblo (`render/eye.ts`), la luz que crece del corazón al ganar. Lo que va debajo de un título sale con él o después, nunca antes.
- **Nada verde tapa una tilde ni un número** de las letras de madera (`CLEAR`, en `letters.ts`), y una cifra sale entera, no a trozos.
- **Un adorno que falla no para el juego:** lo que se dibuja con algo que no se sabe antes (una palabra, el tamaño de la ventana) va dentro de `adorn` (`living.ts`), que dice el error y sigue.
- **La interfaz crece con la ventana,** como el mundo: a 1920x1080, la mitad más (`interfaceScale`, en `render/framing.ts`). Por eso sus medidas se escriben en `rem`, en `--px` (un píxel de sus dibujos) o en `--unit` (lo demás), y no en `px`, que solo valen donde nunca crece: ventanas pequeñas y dedos. Para otro tamaño se cambia eso, no el dibujo.
- **Lo que mide algo** de la interfaz o de la ventana, y lo guarda, lo vuelve a medir cuando avisa `onSized` (`page.ts`), y no con `resize`, que llega antes de que la interfaz tenga su tamaño nuevo.
- **De quién es la vida** lo dicen un lazo y un sombrero en el tallo (`token`, en `growth/pieces.ts`), con el color y la forma del jugador. El tallo es verde para todos.
- **Lo que se lee va sobre una hoja,** también el reloj. En una ventana pequeña el reloj deja sitio a las letras grandes, salvo cuando quedan menos de 10 s para que anochezca o amanezca.

## Antes de darlo por terminado

1. **En tira:** `pnpm ver clip <nombre>`. Tapa el nombre: ¿se entiende qué hace? ¿Algún fotograma sobra, salta o es igual a otro?
2. **En el juego, de día y de noche,** con una `rafaga` a un fotograma por tick o dos.
3. **Rodeado:** `noche-48` y `pelea-48`. ¿Se distingue y se sabe qué va a hacer?
4. **`pnpm luz` y `pnpm medir`.**
