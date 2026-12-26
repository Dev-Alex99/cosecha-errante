import '@fontsource/jersey-15/latin-400.css';
import './style.css';
import { Phase, type ClientMessage, type RosterEntry, type ServerMessage } from '@ce/shared';
import { toggleMute, unlockAudio } from './audio.ts';
import { Game } from './game.ts';
import { $, Hud } from './hud.ts';
import { Controls } from './input.ts';
import { LocalLink, RemoteLink, type Link } from './net.ts';
import { View } from './view.ts';

const ERRORS = {
  full: 'La sala ya tiene 4 jugadores.',
  'not-found': 'No existe ninguna sala con ese código.',
  busy: 'El servidor está lleno. Prueba en unos minutos.',
  'bad-request': 'El servidor no entendió la petición.',
  'room-failed': 'La sala falló. Recarga la página y crea otra.',
} as const;

const view = new View();
try {
  await view.init($('#stage'));
} catch (cause) {
  $('#play').hidden = true;
  $('#unsupported').hidden = false;
  throw cause;
}
const hud = new Hud(view.assets);
const controls = new Controls($('#stage'));
const lobby = $<HTMLDialogElement>('#lobby');
const nameInput = $<HTMLInputElement>('#name'),
  codeInput = $<HTMLInputElement>('#code');

let game: Game | null = null;
let local: LocalLink | null = null;
let roster: RosterEntry[] = [];
let me = -1,
  code = '';

nameInput.value = localStorage.getItem('ce:name') ?? '';
codeInput.value = new URLSearchParams(location.search).get('sala') ?? '';

function setBusy(busy: boolean): void {
  for (const b of document.querySelectorAll<HTMLButtonElement>('#play button')) b.disabled = busy;
}

function showLobby(phase: number): void {
  const solo = code === '';
  controls.enabled = phase === Phase.Playing;
  if (phase === Phase.Playing) {
    lobby.close();
    return;
  }
  const kills =
    game?.latest?.players
      .map((p) => `${roster.find((r) => r.id === p.id)?.name ?? '?'}: ${p.kills} bajas`)
      .join('\n') ?? '';
  const [title, text, go] =
    phase === Phase.Won
      ? ['¡Llegaron!', `La bestia descansa en tierras nuevas.\n${kills}`, 'Otra travesía']
      : phase === Phase.Lost
        ? [
            'La bestia cayó',
            `Llegaron al ${Math.round((game?.latest?.progress ?? 0) * 100)}% del camino, día ${game?.latest?.day ?? 1}.\n${kills}`,
            'Intentar de nuevo',
          ]
        : [
            `Sala ${code}`,
            `Comparte el código o este enlace:\n${location.origin}/?sala=${code}\n\n${roster.length} de 4: ${roster.map((r) => r.name).join(', ')}`,
            'Zarpar',
          ];
  if (phase === Phase.Lobby && solo) return;
  $('#lobbyTitle').textContent = title;
  $('#lobbyText').textContent = text;
  $('#go').textContent = go;
  if (!lobby.open) lobby.showModal();
}

function connect(link: Link, open: () => void): void {
  setBusy(true);
  $('#error').textContent = '';
  const next = new Game(link, view, hud, controls);
  next.onPhase = showLobby;
  link.onMessage = (m: ServerMessage) => {
    if (m.t === 'welcome') {
      me = m.id;
      code = m.code;
      game = next;
      next.welcome(m.id, m.snapshotEvery);
      $('#menu').hidden = true;
      $('#hud').hidden = false;
      if (code) history.replaceState(null, '', `?sala=${code}`);
    } else if (m.t === 'roster') {
      roster = m.players;
      hud.team(roster, me);
      if (next.latest?.phase === Phase.Lobby) showLobby(Phase.Lobby);
    } else if (game)
      hud.banner(m.reason === 'room-failed' ? ERRORS[m.reason] : 'Se perdió la partida. Recarga la página.', Infinity);
    else {
      $('#error').textContent = ERRORS[m.reason];
      setBusy(false);
    }
  };
  link.onStatus = (s) => {
    if (s === 'open') hud.clearBanner();
    else if (s === 'reconnecting') hud.banner('Reconectando…', Infinity);
    else if (game) hud.banner('Sin conexión. Recarga la página.', Infinity);
    else {
      $('#error').textContent = 'No se pudo conectar con el servidor.';
      setBusy(false);
    }
  };
  $('#go').onclick = () => link.send({ t: next.latest?.phase === Phase.Lobby ? 'start' : 'restart' });
  open();
}

function playerName(): string {
  const name = nameInput.value.trim() || 'Pastor';
  localStorage.setItem('ce:name', name);
  unlockAudio();
  return name;
}
function online(first: ClientMessage): void {
  const link = new RemoteLink();
  connect(link, () => link.open(first));
}

$('#solo').onclick = () => {
  const name = playerName(),
    link = new LocalLink();
  local = link;
  connect(link, () => link.open(name));
  link.send({ t: 'start' });
};
$('#create').onclick = () => online({ t: 'create', name: playerName() });
$('#play').onsubmit = (e) => {
  e.preventDefault();
  const room = codeInput.value.trim().toUpperCase();
  if (room.length === 4) online({ t: 'join', name: playerName(), code: room });
  else {
    $('#error').textContent = 'El código tiene 4 caracteres.';
    codeInput.focus();
  }
};
$('#leave').onclick = () => {
  location.href = location.pathname;
};
lobby.addEventListener('cancel', (e) => e.preventDefault());
addEventListener('keydown', (e) => {
  if (e.code === 'KeyM' && controls.enabled) hud.banner(toggleMute() ? 'Sonido apagado' : 'Sonido encendido', 1);
});

// El navegador deja de llamar a requestAnimationFrame con la pestaña oculta: en solitario eso pausa la partida.
let last = performance.now(),
  frames = 0,
  since = last;
function loop(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (game) game.frame(dt);
  else view.render(dt, null);
  frames++;
  if (now - since >= 1000) {
    hud.stats(`${Math.round((frames * 1000) / (now - since))} fps`);
    frames = 0;
    since = now;
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// For `pnpm ver`. Vite replaces MODE with a constant, so the production build drops this block (check-build.mjs).
if (import.meta.env.MODE !== 'production')
  Object.assign(window, {
    __ce: {
      view,
      get game() {
        return game;
      },
      // SPIKE: lets scripts/luz/medir.ts put the solo game in a scenario.
      get host() {
        return (local as unknown as { host: unknown } | null)?.host;
      },
    },
  });
