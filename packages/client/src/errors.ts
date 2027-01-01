import type { ErrorReason } from '@ce/shared';
import { OUTDATED } from './page.ts';

/** What whoever asked for a game is told when there is none. */
export const ERRORS: Record<ErrorReason, string> = {
  full: 'La sala ya tiene 4 jugadores.',
  'not-found': 'No existe ninguna sala con ese código.',
  'no-village': 'Ese pueblo no está en el servidor. Revisa el código. Si nadie lo abre en un año, se borra.',
  'villages-away': 'El servidor no puede abrir ahora los pueblos guardados. No se ha borrado nada: prueba más tarde.',
  'strange-village': 'Ese pueblo no se puede abrir ahora, pero no se ha borrado. Prueba más tarde.',
  busy: 'El servidor está lleno. Prueba en unos minutos.',
  'bad-request': 'El servidor no entendió la petición.',
  'room-failed': 'La sala falló. Recarga la página y crea otra.',
  outdated: OUTDATED,
  replaced: 'Seguiste la partida en otra pestaña. Recarga esta para volver aquí.',
  restarting: 'El servidor se reinicia y la partida terminó. Recarga en un minuto.',
  draining: 'El servidor va a reiniciarse y ya no abre salas. Prueba en unos minutos.',
  'too-many-rooms': 'Hay demasiadas salas abiertas desde tu red. Cierra alguna o únete a una.',
  'too-many-tries': 'Demasiados intentos seguidos. Espera un minuto y recarga la página.',
};
export const SEAT_IS_GONE = 'Tu asiento ya no está. Prueba a entrar con el código o crea otra sala.';
