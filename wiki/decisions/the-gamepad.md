# El mando

Decisiones del issue #105, a 1 ene 2027. Nadie del proyecto tenía un mando: todo se probó con uno simulado ([lo que falta](../environment/never-tested.md)).

- **Los botones se nombran por su sitio.** La misma posición se llama A, B o ✕ según la marca. Solo se dibuja la letra si el navegador dice el fabricante (Sony, Microsoft, Nintendo); si no, cuatro puntos con uno encendido.
- **Una mira en el suelo.** Con el ratón, la flecha dice dónde caerá la bomba; con una palanca, nada lo decía. Lleva dos tonos porque uno solo se pierde en la nieve o en la lava.
- **Al soltar la palanca, la mira se queda.** La palanca vuelve al centro en menos de una décima, así que la distancia se acerca despacio y se aleja de golpe. Sin eso, soltar acercaba la mira al jugador.
- **Esquivar va en el botón superior izquierdo y también en el de la derecha.** En el primero no hay que soltar la palanca que apunta; el segundo es donde muchos lo buscan.
- **Sin ayuda para apuntar,** por el issue: quien juega con mando y quien juega con ratón siguen las mismas reglas.
- **El código de una sala se escribe con una ruleta** de 32 letras en el propio campo, no con un teclado en pantalla: son cuatro letras, y el teclado habría tapado el menú.
- **En los menús no hay un recuadro nuevo.** Mueve el foco de la página, y las flores que ya se abrían hacen el resto. En la sala no bastaba: allí una flor abierta dice qué dificultad está elegida, y dos abiertas no dicen cuál se va a pulsar. Lleva al lado el dibujo del botón.
- **Sin haber tocado una palanca, apunta hacia donde mira el granjero.** La primera versión disparaba adonde había quedado el ratón, que nadie estaba mirando.
- **La palanca que ya estaba inclinada no elige nada en la página que se abre** hasta que vuelve al centro. Quien pausaba corriendo hacia abajo acababa en «Salir» en menos de un segundo.
- **El botón que despierta al mando no hace nada más,** salvo saltar la escena que se esté contando, la de entrada o la del final. Los navegadores no anuncian un mando hasta que se pulsa uno, y ese primer toque no iba dirigido a nada. Las palancas no saltan ninguna: una gastada lo haría sola.

Relacionado: [la interfaz de savia](the-sap-interface.md), [la escena de entrada](the-entrance-scene.md).
