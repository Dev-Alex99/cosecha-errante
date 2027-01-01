# Publicar

Lo que necesita el juego de cualquier alojamiento, y cómo se ajusta.

## Qué debe garantizar el alojamiento

- **Un solo proceso.** Las salas viven en su memoria: con dos copias, un código de sala solo existe en una de ellas. Sin escalado automático y sin versión nueva y vieja a la vez.
- **Siempre encendido.** Nada de dormir por inactividad ni de reinicios sin aviso: terminan las partidas.
- **WebSocket en `/ws`**, sin límite de duración. El servidor llama a cada jugador cada 10 s, así que un cierre por inactividad de más de 20 s no molesta.
- **HTTPS**, que pone el proxy, y la cabecera `Host` tal como la escribe el navegador.
- **Al parar, SIGTERM o SIGINT** y 3 s de margen. El servidor avisa a los jugadores y sale con 0. Otra señal los deja «Reconectando…».
- **Salud:** `GET /health` responde 200 y cuántas salas hay.
- **Memoria,** medida el 31 de diciembre de 2026 en la máquina del proyecto: 115 MB el proceso y hasta 5 MB por sala, con cuatro jugadores que no paran durante una travesía entera; la mitad es la grabación. Con 20 salas así, unos 215 MB.
- **Red,** medida el 27 de diciembre de 2026: 28 MB por jugador y hora. Una sala ocupa cerca del 1% de un núcleo; en un servidor alquilado está sin medir.

La imagen no necesita permisos especiales. Sí necesita un volumen en `/app/villages` para que los pueblos de los grupos sobrevivan a cada despliegue: [cómo se guardan](#los-pueblos). Si quieres conservar también las partidas de las salas que fallan, monta otro en `/app/recordings`. En los dos debe poder escribir el usuario `node` (1000).

## En un servidor compartido, con Docker Compose

CI publica en `ghcr.io/dev-alex99/cosecha-errante` la imagen de cada commit de `main` que pasa: `main` es la última, y también está cada una con su commit completo. El servidor la descarga; no compila nada.

[compose.yaml](../compose.yaml) la arranca con medio núcleo, 384 MB, sin permisos y con el disco de solo lectura, para que no pueda estorbar a lo que haya al lado. Solo escribe en el volumen `villages`. Falta el proxy, que pone el alojamiento, y debe llegar al puerto 8787 del servicio `game`.

- **En Coolify:** aplicación desde el repositorio público, con *Docker Compose* y `/compose.yaml`. El dominio va en el servicio `game`, con `:8787` al final. Así tiene su propia red; como imagen suelta compartiría la de los demás proyectos. Desactiva el despliegue automático, que cortaría las partidas en cada cambio.
- **Volver a una versión:** `VERSION=<commit completo>` y desplegar otra vez.

## Variables

| Variable | Para qué |
|---|---|
| `PORT`, `LISTEN_HOST` | Puerto (8787) e interfaz (todas) |
| `ADDRESS_HEADER` | Con un proxy delante, la cabecera en la que escribe la dirección del jugador. Vacía por defecto: cuenta la conexión |
| `PROXY_ADDRESSES` | Desde dónde se conecta el proxy, separado por comas: `10.0.3.2, 192.0.2.0/24`. Por defecto, cualquier red privada |
| `PUBLIC_ORIGIN` | Dónde encuentra el juego la gente: `https://juego.example`. Con ella, [el enlace lleva una imagen](#el-enlace-en-un-chat) en los chats. Vacía por defecto |
| `ALLOWED_ORIGINS` | Páginas de otros dominios que pueden conectarse, separadas por comas: `https://juegos.example`. Vacía por defecto |
| `VILLAGES_DIR` | Carpeta donde se guardan los pueblos. En la imagen, `/app/villages`. Vacía, no se guarda ninguno |
| `RECORDINGS_DIR`, `CODE_VERSION` | Dónde se guardan las salas que fallan, y de qué versión son. En la imagen, `CODE_VERSION` se pasa al construirla |

Un valor mal escrito impide arrancar, y el error dice cuál. La excepción es `VILLAGES_DIR`: si ahí no se puede escribir, el juego funciona igual sin guardar pueblos y el registro lo dice con una línea `warning`.

## La dirección del jugador

Los límites cuentan por dirección, así que quien pueda inventarse la suya se los salta. Y si el servidor ve siempre la del proxy, todos los jugadores comparten los de uno.

| Qué hay delante | Qué se configura |
|---|---|
| Nada | Nada. Ninguna cabecera cuenta |
| Un proxy que añade la dirección **al final** de `X-Forwarded-For`, que es lo habitual | `ADDRESS_HEADER=X-Forwarded-For`. Solo se lee la última |
| Un proxy que escribe la dirección **sola** en una cabecera, como `X-Real-IP`; o varios seguidos, si el último la conserva así | `ADDRESS_HEADER=<esa cabecera>`. Con más de una dirección dentro, no se cree ninguna |

Dos condiciones que el servidor no puede comprobar:

- **El proxy reemplaza esa cabecera** si la envía el visitante, o en `X-Forwarded-For` añade la suya detrás.
- **Solo el proxy llega al puerto.** Quien se conecta desde fuera de `PROXY_ADDRESSES` cuenta con su propia dirección, diga lo que diga. Pero desde la misma red privada se le creería: si la comparte con alguien, nombra solo el proxy. Con varios proxies seguidos, nadie debe poder llegar al último sin pasar por el primero. Con Docker, publica el puerto en `127.0.0.1`, porque lo que entra por él puede parecer de la red privada.

**Compruébalo en el sitio real** con el mismo código que está publicado. Este programa abre salas diciendo cada vez que viene de otra dirección, y debe acabar en `{"opened":10,"refused":"too-many-rooms"}`. Si pasa de 10, cualquiera puede saltarse los límites:

```sh
node packages/server/test/visitor.ts wss://partidas.example/ws <esa cabecera>
```

Déjalo abierto y crea una sala desde otra red, como la del móvil: si dice que hay demasiadas, todos cuentan como uno. El registro también avisa con una línea `warning` si la cabecera no llega, si parece haber un proxy sin configurar o si alguien entra sin pasar por él.

## El enlace en un chat

Quien pega el enlace del juego, o una invitación, ve el título y la descripción de la página. Para que salga también una imagen hace falta su dirección completa, y el servidor solo la sabe si se la dices: `PUBLIC_ORIGIN=https://juego.example`.

- **Solo `https://` y el dominio,** con su puerto si no es el normal: sin carpeta ni barra final. En una subcarpeta la imagen no se encontraría; ahí, déjala vacía.
- **Nunca sale de la petición:** la cabecera `Host` la escribe quien pregunta.
- **Sin ella** la página sale como se compiló, sin ninguna de esas etiquetas. También si la página la sirve otro sitio en lugar de este servidor.
- **Compruébalo** con `curl -s https://juego.example/ | grep -o 'og:image" content="[^"]*'`, y abre la dirección que diga. Los chats recuerdan un tiempo lo que vieron: un enlace que ya se había pegado puede tardar en cambiar.

La imagen es `packages/client/public/preview.png`, y las etiquetas las pone `packages/server/src/preview.ts`, con el título y la descripción de `index.html`.

## Límites

| Límite | Valor |
|---|---|
| Jugadores por sala | 4 |
| Salas a la vez | 200; 10 creadas desde la misma dirección |
| Entrar o volver a una sala | 60 seguidas por dirección; después, una por segundo |
| Códigos equivocados | 10 seguidos por dirección; después, uno cada 6 s |
| Asiento de quien pierde la conexión | 45 s |
| Pueblos nuevos | 20 seguidos por dirección; después, uno por hora |
| Pueblos guardados | 20 000, de 16 kB como mucho |

En IPv6 cuentan como la misma dirección todas las de un /48. Están en `limits.ts`, `rooms.ts` y `villages.ts`, en `packages/server/src/`.

## Los pueblos

Cuando una sala llega al pueblo por primera vez, el servidor le da un código de 8 letras y números. Quien lo tenga puede volver otro día, y encuentra el pueblo y el viaje donde los dejaron. No hay cuentas: el archivo solo lleva la partida, sin nombres ni direcciones, y **el código es la única llave**. No lo publiques ni lo pegues en un issue; en el registro sale solo su principio. En el enlace va detrás de `#`, que el navegador no envía: así tampoco queda en el registro de accesos del proxy.

- **Un archivo por pueblo,** `<código>.json`, de unos 3 kB. Se escribe al llegar al pueblo, al terminar cada nivel de una obra, al irse, al acabar el viaje y al parar el servidor.
- **Nunca queda uno a medias:** se escribe aparte y sustituye al anterior cuando ya está en el disco. Si el disco está lleno, los jugadores leen que no se ha guardado y el servidor lo intenta cada 10 s.
- **Un archivo dañado, o de una versión más nueva,** no se abre ni se toca, y el registro lo dice. Una versión nueva del juego sí entiende los de las anteriores.
- **Se borran solos** los que nadie abre en 365 días. Uno en el que no hay nada hecho no llega a guardarse.
- **Si no hay carpeta o no se puede escribir en ella,** los jugadores leen que los pueblos no se pueden abrir ahora y que no se ha borrado nada. **Si el volumen es nuevo y está vacío,** leen que su pueblo no está en este servidor. En los dos casos su navegador no olvida ningún código por sí solo: basta con volver a montar el volumen o recuperar la copia.
- **Si no cabe ninguno más,** o desde una dirección se han creado demasiados, esa sala juega igual, lee que su pueblo no se guarda y el registro lo dice con una línea `warning`.

**Copia de seguridad.** Se puede hacer con el juego en marcha, porque cada archivo está siempre entero:

```sh
docker cp <contenedor>:/app/villages ./pueblos-$(date +%F)
```

**Recuperarla.** No hace falta reiniciar: cada archivo se lee cuando alguien abre su pueblo. Si su sala está abierta en ese momento, lo próximo que guarde sustituye al de la copia. Solo hay que reiniciar si el servidor arrancó sin poder usar la carpeta, y eso lo dice el registro.

```sh
docker run --rm --volumes-from <contenedor> -v "$PWD/pueblos-2026-12-31:/copia:ro" node:22-slim \
  sh -c 'cp /copia/*.json /app/villages && chown -R node:node /app/villages'
```

**Para borrar un pueblo,** borra su archivo cuando no haya nadie en él: una sala abierta lo volvería a guardar.

## Cambiar de versión sin cortar partidas

`SIGUSR2` vacía el servidor: deja de abrir salas, las que hay siguen, y sale con 0 cuando termina la última.

```sh
docker kill --signal USR2 <contenedor>     # o, dentro de él: kill -USR2 1
```

- Quien intenta crear una sala lee que pruebe en unos minutos. A las que hay se puede entrar y volver.
- Una sala termina cuando se van todos, cuando piden otra partida o tras 2 minutos sin nadie jugando, para que una pestaña olvidada no lo retenga.
- Tarda lo que dure la partida más larga. `SIGTERM` la corta en cualquier momento, también si el alojamiento la envía al desplegar: vacía antes.
- Si el alojamiento vuelve a arrancar lo que termina, arrancará la versión que tenga: déjale la nueva preparada.

## Saber si la región es buena

La línea `leave` del registro dice cuánto tarda la red en ir y volver hasta cada jugador, en ms, medida al entrar y cada 10 s:

```json
{"event":"leave","room":"6WUF","player":0,"latency":{"median":120,"p95":125,"samples":4}}
```

Hasta 150 ms se juega bien. Quien pierde la conexión y vuelve deja una línea por conexión. Si un proxy contesta él mismo a las llamadas en vez de pasarlas al navegador, saldrá un número demasiado bajo.

## Otras formas de publicarlo

**En una subcarpeta** no hay que cambiar nada: las rutas son relativas. El proxy quita la carpeta antes de pasar la petición (`/juego/ws` llega como `/ws`), y la dirección acaba en `/`.

**El juego en un sitio y las partidas en otro:** se compila con la dirección del servidor, y el servidor nombra la página.

```sh
VITE_SERVIDOR=https://partidas.example pnpm build        # sube packages/client/dist a https://juegos.example
ALLOWED_ORIGINS=https://juegos.example pnpm start         # en partidas.example
```

Si la página usa `https`, la dirección de las partidas también. Dentro de un marco cuenta el dominio del marco, no el de la página que lo contiene: es el `Origin` de la petición a `/ws` en las herramientas del navegador.

**Por qué no se acepta cualquier página.** Los navegadores dejan que cualquier web abra un WebSocket contra cualquier servidor. Una web ajena podría llenar las salas desde las direcciones de sus visitantes, y los límites por dirección no lo notarían. Por eso, sin configurar nada, solo entra la página cuyo dominio es el mismo al que se conecta, y el resto recibe un 403. Si un proxy cambia la cabecera `Host`, haz que la conserve (en nginx, `proxy_set_header Host $host`) o nombra el dominio en `ALLOWED_ORIGINS`. Quien no usa un navegador puede escribir el origen que quiera: a ese lo frenan los límites, no esta lista.
