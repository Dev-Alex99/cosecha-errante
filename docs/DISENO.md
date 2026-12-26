# Diseño

## La idea en una frase
Una granja que camina: aliméntala para llegar, defiéndela para sobrevivir y no dejes que la cosecha despierte.

## De dónde sale la diversión
Cada cultivo del almacén, que es **común a todo el equipo**, sirve para una sola cosa:

1. **Dispararlo:** es tu mejor arma.
2. **Dárselo a la bestia:** sin comida se detiene y pierde vida; bien alimentada camina un 35% más rápido.

Y cada planta madura plantea otra apuesta: cosecharla ya, esperar a que esté *inquieta* (rinde el doble) o dejar que *despierte* y matarla (rinde el triple). Las plantas despiertas también aplastan parásitos, así que se pueden usar a propósito.

Toda mecánica nueva debe reforzar una de esas dos decisiones. Si no lo hace, no entra.

## Ritmo
- **Día (60 s):** plantar, regar, cosechar, alimentar.
- **Noche (45 s):** los parásitos suben al caparazón y van a por el corazón, los cultivos o los jugadores.
- **Final:** ganas al completar el camino; pierdes si la bestia muere. Caer no elimina a nadie: un compañero te levanta gratis, o te levantas solo a costa de la vida de la bestia.

## Contenido del prototipo

| Cultivo | Arma | Comida | Si despierta |
|---|---|---|---|
| Maíz | Ráfaga en abanico | 5 | Dispara a distancia |
| Chile | Llamarada que quema | 7 | Embiste |
| Calabaza | Bomba de área | 17 | Golpe sísmico |

| Parásito | Qué busca |
|---|---|
| Garrapata | El corazón; se distrae si te acercas |
| Langosta | Los cultivos |
| Avispa | A ti, desde lejos (desde la noche 2) |

## Versión 1.0
- 10 cultivos, 8 parásitos, 3 jefes y 3 biomas; el bioma cambia qué crece bien y quién ataca.
- **Bifurcaciones:** cada amanecer el equipo vota el camino (más corto, más rico o más peligroso).
- **Mutaciones:** matar plantas despiertas da savia para elegir una de tres mejoras.
- 4 personajes con una habilidad propia, sin roles obligatorios.
- **Progreso entre partidas:** semillas, personajes y adornos para el caparazón. Abre opciones, no poder bruto.
- Partida objetivo: 25-35 minutos. La del prototipo dura unos 6.

## Fuera de la 1.0
Mundo abierto, romances, comercio, competitivo, cuentas de usuario y matchmaking público.

## Presupuesto técnico

| Límite | Objetivo |
|---|---|
| Descarga inicial | < 500 kB comprimida |
| Fotogramas | 60 fps en un portátil con gráfica integrada |
| Snapshot | < 1,4 kB (cabe en un paquete) |
| Latencia jugable | Hasta 150 ms |
