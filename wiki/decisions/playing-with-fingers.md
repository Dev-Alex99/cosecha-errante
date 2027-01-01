# Jugar con el dedo

Decisiones del issue #106, a 1 ene 2027. Nadie lo ha probado en un teléfono de verdad: todo son toques simulados en Chrome ([lo que falta](../environment/never-tested.md)).

- **La única ayuda es la del toque,** y se decide al apoyar el dedo: va al enemigo más cercano al alcance y no sigue a nadie. Si siguiera, mantener pulsado apuntaría solo. Se midió con dos bots en la alta, 200 partidas de cada uno y tamaño de equipo: quien solo da toques (`aToques`) gana entre el 7% y el 36% de los viajes; quien apunta con el doble de error que un ratón (`conPulgar`), entre el 45% y el 63%, y `adaptativa`, entre el 62% y el 77%. Ese doble de error es una suposición: nadie lo ha medido con personas.
- **Un toque en el cultivo sin nadie al alcance no lo gasta:** suena y tiembla como lo que no se puede hacer. Antes se tiraba hacia donde se apuntó la última vez, a veces al lado contrario. Quien arrastra lo tira adonde quiera, y la honda, que no gasta nada, dispara siempre.
- **El granjero mira adonde se apuntó por última vez** y, hasta entonces, hacia donde anda, como con el mando. La cámara sigue a la mira: si al soltar volviera a otro sitio, iría y vendría con cada disparo. Con el ratón quieto en (0,0), antes miraba siempre arriba a la izquierda.
- **La bomba sale al soltar; lo demás, mientras dura.** Así se puede llevar antes la mira a su sitio, y volver al botón la cancela.
- **1,3 px por unidad.** A 1 px, una garrapata medía unos 2 mm. Los píxeles de un dibujo no salen todos iguales, y solo se ve ampliando una captura. Si las barras del navegador quitan alto, cede la escala: nunca se ven menos de 560x300 unidades.
- **En los botones hay objetos, no el granjero.** Con su contorno de color parecía un jugador más. Esquivar es una bota con su estela.
- **La flor a la izquierda de los cultivos abre las cartas.** La frase entera («Elige una mejora») caía sobre el granjero cuando estaba en la parte baja del caparazón.
- **Las cartas salen arriba y son opacas.** Abajo quedaban bajo los pulgares, y con el velo no se leían sobre una pelea.
- **`click` no basta.** Los navegadores solo lo dan al primer dedo, y el otro pulgar ya está andando: cada botón se pulsa al levantar el dedo encima de él.
- **Un ratón o una tecla se llevan los botones,** y un toque los trae de vuelta. Una prueba que use `page.click` en un teléfono los hace desaparecer: hay que usar `page.tap`.
- **En el menú, cada fila mide 44 px si el puntero es un dedo.** Medían entre 18 y 25, y solo se vio al medir con `elementFromPoint` fuera de la partida. En la sala no cabían filas así: lo que crece es la zona que nota el dedo, no el dibujo.

Relacionado: [el mando](the-gamepad.md), [la interfaz de savia](the-sap-interface.md).
