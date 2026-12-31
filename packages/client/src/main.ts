import '@fontsource/jersey-15/latin-400.css';
import './style.css';
import {
  Difficulty,
  Phase,
  type ClientMessage,
  type ErrorReason,
  type RosterEntry,
  type RunState,
  type ServerMessage,
} from '@ce/shared';
import { Cards } from './cards.ts';
import { handsOf, waitingFor, type Choice } from './choices.ts';
import { codeLater, type Code } from './code.ts';
import { lostText } from './alerts.ts';
import { DIFFICULTIES, DifficultyChoice } from './difficulty.ts';
import { Game } from './game.ts';
import { growAll } from './growth/living.ts';
import { $, Hud, mark } from './hud.ts';
import { Controls, isKey, keyName, type Action } from './input.ts';
import { LocalLink, RemoteLink, gamesUrl, savedSeat, type Link } from './net.ts';
import { setUpPause } from './pause.ts';
import { MissingArt, View } from './render/view.ts';
import { awaitGesture, hush, toggleMute } from './sound/audio.ts';
import type { OfferedId } from './entities/index.ts';
import { DAWN_LASTS, PASS_NEWS } from './entities/pass.ts';
import { tourOf } from './tour.ts';
import { stillAsked } from './upgrades.ts';
import { setUpVolume, showVolumes } from './volume.ts';

const ERRORS: Record<ErrorReason, string> = {
  full: 'La sala ya tiene 4 jugadores.',
  'not-found': 'No existe ninguna sala con ese código.',
  busy: 'El servidor está lleno. Prueba en unos minutos.',
  'bad-request': 'El servidor no entendió la petición.',
  'room-failed': 'La sala falló. Recarga la página y crea otra.',
  outdated: 'Hay una versión nueva del juego. Recarga la página.',
  replaced: 'Seguiste la partida en otra pestaña. Recarga esta para volver aquí.',
  restarting: 'El servidor se reinicia y la partida terminó. Recarga en un minuto.',
  draining: 'El servidor va a reiniciarse y ya no abre salas. Prueba en unos minutos.',
  'too-many-rooms': 'Hay demasiadas salas abiertas desde tu red. Cierra alguna o únete a una.',
  'too-many-tries': 'Demasiados intentos seguidos. Espera un minuto y recarga la página.',
};
const SEAT_IS_GONE = 'Tu asiento ya no está. Prueba a entrar con el código o crea otra sala.';

for (const el of document.querySelectorAll<HTMLElement>('[data-keys]'))
  el.textContent = el.dataset
    .keys!.split(' ')
    .map((action) => keyName(action as Action))
    .join('');

// Nobody can ask for a keyboard, but whoever has a mouse or a touchpad has one. Without any pointer at all there is no
// notice: some remote desktops do not tell of theirs. A mouse can also come later.
const touch = matchMedia('(any-pointer: coarse)'),
  mouse = matchMedia('(any-pointer: fine)');
const askForMouse = (): void => {
  $('#needsMouse').hidden = mouse.matches || !touch.matches;
};
for (const pointer of [touch, mouse]) pointer.addEventListener('change', askForMouse);
askForMouse();

awaitGesture();
const view = new View();
try {
  await view.init($('#stage'));
} catch (cause) {
  $('#play').hidden = true;
  if (cause instanceof MissingArt)
    $('#unsupported').textContent = 'No se pudieron descargar los dibujos. Revisa tu red y recarga la página.';
  $('#unsupported').hidden = false;
  throw cause;
}
const hud = new Hud(view.assets);
/**
 * Whatever could not be brought before, a limited number of times more. The browser does not always know that the
 * network is back, so it is also said whenever the game or its connection shows that it may be worth it.
 */
function askAgain(): void {
  void parts.load();
  void view.later.load();
  void view.countries?.load();
  void sound?.library.later.load();
}
addEventListener('online', () => {
  if (game) askAgain();
});
const controls = new Controls($('#stage'), (x, y) => view.screenToWorld(x, y));
const lobby = $<HTMLDialogElement>('#lobby'),
  pause = $<HTMLDialogElement>('#pause'),
  volume = $<HTMLDialogElement>('#volume');
const nameInput = $<HTMLInputElement>('#name'),
  codeInput = $<HTMLInputElement>('#code');

let game: Game | null = null;
let current: Link | null = null;
let roster: RosterEntry[] = [];
let run: RunState | null = null;
let playing = false;
/** Whether what the player asks for arrives. */
let connected = true;
/** The server no longer has some drawing or sound. The player is told once. */
let outdated: 'no' | 'untold' | 'told' = 'no';
let me = -1,
  code = '';

nameInput.value = localStorage.getItem('ce:name') ?? '';
const invitation = (new URLSearchParams(location.search).get('sala') ?? '').toUpperCase();
codeInput.value = invitation;

function setBusy(busy: boolean): void {
  for (const b of document.querySelectorAll<HTMLButtonElement>('#play button')) b.disabled = busy;
}

/** Of the window with the results, which waits for the sun to come up. */
let sunrise = 0;
function showLobby(phase: number): void {
  const solo = code === '',
    before = playing;
  playing = phase === Phase.Playing;
  clearTimeout(sunrise);
  // It ended while this player looked at the menu.
  if (!playing) for (const menu of [volume, pause, cards]) menu.close();
  attend();
  if (phase === Phase.Playing) {
    askAgain();
    if (lobby.open) mark('close', lobby);
    lobby.close();
    return;
  }
  // Whoever has lived the last night sees how it ends.
  if (phase === Phase.Won && before && !document.hidden) {
    hud.banner(...PASS_NEWS.won);
    sunrise = window.setTimeout(showLobby, DAWN_LASTS, phase);
    return;
  }
  const kills =
    run?.players
      .map(
        ({ id, kills: n }) =>
          `${roster.find((r) => r.id === id)?.name ?? '?'}: ${n ?? 0} ${n === 1 ? 'baja' : 'bajas'}`,
      )
      .join('\n') ?? '';
  const [title, text, go] =
    phase === Phase.Won
      ? [
          solo ? '¡Llegaste!' : '¡Llegaron!',
          `${solo ? 'Superaste' : 'Superaron'} la última noche y la bestia cruza el paso hacia tierras nuevas.\n${kills}`,
          'Otra travesía',
        ]
      : phase === Phase.Lost
        ? ['La bestia cayó', `${lostText(game?.latest ?? null, solo)}\n${kills}`, 'Intentar de nuevo']
        : solo
          ? ['Jugar solo', 'Elige cómo quieres la travesía.', 'Zarpar']
          : [
              `Sala ${code}`,
              `Comparte el código o este enlace:\n${new URL(`?sala=${code}`, location.href).href}\n\n${roster.length} de 4: ${roster.map((r) => r.name).join(', ')}`,
              'Zarpar',
            ];
  $('#lobbyTitle').textContent = title;
  $('#lobbyText').textContent = text;
  $('#go').textContent = go;
  if (lobby.open) return;
  lobby.showModal();
  mark('open', lobby);
}

/** Whether the game goes on and listens to the player, with whatever is open over it. */
function attend(): void {
  controls.enabled = playing && !pause.open;
  const stopped = game?.pause(pause.open) ?? false;
  hush(stopped && !volume.open);
  // It is said once, so it waits until no menu covers it.
  if (outdated !== 'untold' || !controls.enabled || volume.open) return;
  outdated = 'told';
  hud.banner('Hay una versión nueva del juego. Recarga la página al terminar la partida.', 8);
}
function noticeNewVersion(): void {
  if (outdated === 'no') outdated = 'untold';
  // Now there is nothing to lose. Whoever plays all the same is told again there.
  if (!current) $('#status').textContent = 'Hay una versión nueva del juego. Recarga la página para jugar con ella.';
  attend();
}
view.later.onGone = noticeNewVersion;

/** What has been asked for and the server has not given yet. */
let asked: OfferedId | null = null;
const cards = new Cards<Choice>({
  icons: hud.icons,
  listens: () => controls.enabled && !volume.open,
  nameOf: (id) => roster.find((r) => r.id === id)?.name ?? 'otro jugador',
  onTake(taken) {
    if ('boon' in taken) current?.send({ t: 'boon', ...taken });
    else {
      asked = taken.upgrade;
      current?.send({ t: 'upgrade', ...taken });
    }
    showChoices();
  },
  onChange() {
    hud.moved();
    tellChoices();
  },
});
controls.over = $('#cards');
controls.choosesElse = (choice) => !volume.open && cards.choose(choice);
/** The run as the rest of the screen shows it, a little after the news of it. */
let seen: RunState | null = null;
function showChoices(): void {
  if (!seen) return;
  const { standing, council } = waitingFor(seen, me, asked, playing);
  cards.offer(handsOf(standing, council));
  tellChoices();
}
/** At the corner, what waits, and which one the key is for. */
function tellChoices(): void {
  if (!seen) return;
  const { standing, council } = waitingFor(seen, me, asked, playing);
  // Also while what was asked for has not arrived: the picture flies to where the row is going to be.
  hud.sap(standing, cards.next !== 'shell');
  hud.shell(council, cards.next === 'shell');
}

const choice = new DifficultyChoice((difficulty) => current?.send({ t: 'difficulty', difficulty }));
/** Who chooses comes with the run, and their name, with the list of players. */
function showDifficulty(): void {
  if (!run) return;
  const mine = run.leader === me,
    name = roster.find(({ id }) => id === run?.leader)?.name ?? 'otro jugador';
  choice.show(run.difficulty, mine, code === '' ? '' : mine ? 'la eliges tú' : `la elige ${name}`);
}

/** With `?dificultad=alta`: whoever makes a room, or plays alone, finds it already chosen. */
function askDifficulty(link: Link): void {
  if (new URLSearchParams(location.search).get('dificultad') === 'alta')
    link.send({ t: 'difficulty', difficulty: Difficulty.Hard });
}

function connect(link: Link, open: () => void, returning = false): void {
  // Only when starting something else while still trying to return to a seat.
  void current?.leave();
  current = link;
  // Returning can take as long as the seat lasts: meanwhile, the player may prefer to start something else.
  setBusy(!returning);
  $('#error').textContent = '';
  $('#status').textContent = returning ? 'Volviendo a tu partida…' : '';
  const next = (latest = new Game(link, view, hud, controls));
  if (States) next.states = new States();
  next.onPhase = (phase) => {
    showLobby(phase);
    showChoices();
  };
  next.onTurn = askAgain;
  next.onRun = (now) => {
    seen = now;
    asked = stillAsked(now, me, asked);
    showChoices();
  };
  link.onMessage = (m: ServerMessage) => {
    if (m.t === 'welcome') {
      me = m.id;
      code = m.code;
      game = next;
      next.welcome(m.id, m.snapshotEvery);
      // It may have been lost with the connection, and the run that comes next says what there is.
      asked = null;
      $('#menu').hidden = true;
      $('#hud').hidden = false;
      if (code) {
        askDifficulty(link);
        history.replaceState(null, '', `?sala=${code}`);
      }
      // Also when it comes back. The sounds that nobody gave up follow the game, each one before its moment: see `prepare`.
      askAgain();
    } else if (m.t === 'roster') {
      roster = m.players;
      hud.team(roster, me);
      showDifficulty();
      if (next.latest?.phase === Phase.Lobby) showLobby(Phase.Lobby);
    } else if (m.t === 'run') {
      ({ run } = m);
      next.updateRun(run);
      showDifficulty();
    } else {
      const lostSeat = m.reason === 'not-found' && (returning || game);
      // A newer server may give a reason this version does not know, and then reloading is the answer.
      const text = lostSeat ? SEAT_IS_GONE : (ERRORS[m.reason] ?? ERRORS.outdated);
      if (game) connectionNotice(lostSeat ? 'Tu asiento ya no está. Recarga la página para entrar otra vez.' : text);
      else fail(text);
    }
  };
  link.onStatus = (s) => {
    if (s === 'open') connectionNotice('');
    else if (s === 'reconnecting') connectionNotice('Reconectando…');
    else if (game) connectionNotice('Sin conexión. Revisa tu red y recarga la página.');
    else fail('No se pudo conectar con el servidor. Revisa tu red y prueba otra vez.');
  };
  $('#go').onclick = () => link.send({ t: next.latest?.phase === Phase.Lobby ? 'start' : 'restart' });
  open();
}

/** What the menu over a game says. Without a connection the server cannot be told that somebody leaves. */
function describePause(): void {
  const difficulty = `Dificultad ${DIFFICULTIES[run?.difficulty ?? Difficulty.Normal].name.toLowerCase()}`;
  const alone = current?.waits;
  $('#pauseTitle').textContent = alone ? 'Pausa' : 'La partida sigue';
  $('#pauseText').textContent = alone
    ? `${difficulty}.\nLa partida te espera. Si sales, se pierde.`
    : `Sala ${code} · ${difficulty}.\n${
        connected
          ? 'Mientras miras este menú no te mueves y pueden herirte. Si sales, dejas tu sitio libre.'
          : 'Sin conexión no se puede avisar a la sala: si sales, tu sitio puede tardar en quedar libre.'
      }`;
}

/** While there is one, nothing the player asks for can arrive. The dialogs cover the screen, so they show it too. */
function connectionNotice(text: string): void {
  connected = text === '';
  hud.notice(text);
  for (const el of document.querySelectorAll('.connection')) el.textContent = text;
  $<HTMLButtonElement>('#go').disabled = !connected;
  describePause();
}

function fail(text: string): void {
  $('#status').textContent = '';
  $('#error').textContent = text;
  mark('fail', $('#error'));
  setBusy(false);
}

function playerName(): string {
  const name = nameInput.value.trim() || 'Pastor';
  localStorage.setItem('ce:name', name);
  return name;
}
function online(first: ClientMessage): void {
  const link = new RemoteLink(gamesUrl(location.href, import.meta.env.VITE_SERVIDOR));
  // Browsers freeze the page they leave, with its connection open, in case the player goes back to it.
  addEventListener('pagehide', () => link.disconnect());
  connect(link, () => link.open(first), first.t === 'resume');
}

$('#solo').onclick = () => {
  const name = playerName(),
    link = new LocalLink();
  if (import.meta.env.MODE !== 'production') link.guide = tourOf(location.search);
  connect(link, () => link.open(name));
  askDifficulty(link);
};
$('#create').onclick = () => online({ t: 'create', name: playerName() });
$('#play').onsubmit = (e) => {
  e.preventDefault();
  const room = codeInput.value.trim().toUpperCase();
  if (room.length === 4) online({ t: 'join', name: playerName(), code: room });
  else {
    fail('El código tiene 4 caracteres.');
    codeInput.focus();
  }
};
function leave(): void {
  for (const button of document.querySelectorAll<HTMLButtonElement>('#leave, #pauseLeave')) button.disabled = true;
  void current?.leave().then(() => (location.href = location.pathname));
}
$('#leave').onclick = leave;
lobby.addEventListener('cancel', (e) => e.preventDefault());
addEventListener('keydown', (e) => {
  if (isKey('mute', e.code) && controls.enabled) hud.banner(toggleMute() ? 'Sonido apagado' : 'Sonido encendido', 1);
});

/** What makes the sounds of the game, and the last game that somebody asked for, which may not have started. */
let sound: ReturnType<Code['sound']['startSound']> | null = null,
  States: Code['sound']['StateSounds'] | null = null,
  /** The sounds of the bosses, which may arrive before what makes them. */
  ofBosses: Code['boss']['made'] | null = null,
  latest: Game | null = null;
/** What each part of the code is for, when it arrives. */
const parts = codeLater({
  sound({ startSound, StateSounds }) {
    sound = startSound();
    sound.library.later.onGone = noticeNewVersion;
    if (ofBosses) sound.library.add('boss', ofBosses);
    States = StateSounds;
    if (latest) latest.states = new StateSounds();
    showVolumes(sound.player);
  },
  letters({ Title, Bloom }) {
    hud.title = new Title($('#title'));
    cards.adorn((i) => new Bloom(i));
  },
  lands(part) {
    view.addLands(part);
    view.countries!.onGone = noticeNewVersion;
  },
  waking: (part) => view.addWaking(part),
  pass: (part) => view.addPass(part),
  boss(part) {
    view.addBosses(part);
    ofBosses = part.made;
    sound?.library.add('boss', part.made);
  },
});
parts.onGone = noticeNewVersion;
// Once the menu has been drawn, and without waiting for a game: whoever plays finds them all here, and a version published
// from then on takes away nothing that this one needs.
requestAnimationFrame(() => setTimeout(() => void parts.load(), 0));

const seat = savedSeat();
// An invitation to another room wins over the seat this tab had.
if (seat && (!invitation || invitation === seat.code)) online({ t: 'resume', ...seat });

// With the tab hidden, browsers give few frames or none. What that means for the game is decided in `Game.frame`.
const showsFps = new URLSearchParams(location.search).has('fps');
let last = performance.now(),
  frames = 0,
  since = last;
function loop(now: number): void {
  // First of all: whatever fails in a frame costs that one, and is told, but the game goes on.
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (game) game.frame(dt);
  else view.render(dt, null);
  growAll(dt);
  frames++;
  if (showsFps && now - since >= 1000) {
    hud.stats(`${Math.round((frames * 1000) / (now - since))} fps`);
    frames = 0;
    since = now;
  }
}
addEventListener('resize', () => hud.fit());
requestAnimationFrame(loop);

setUpPause({
  canOpen: () => controls.enabled && !volume.open,
  describe: describePause,
  openVolume: setUpVolume(controls),
  leave,
  onChange: attend,
});
const credits = $<HTMLDialogElement>('#credits');
credits.addEventListener('close', () => mark('close', credits));
$('#openCredits').onclick = () => {
  credits.showModal();
  mark('open', credits);
};
document.addEventListener('click', (e) => {
  const button = (e.target as Element).closest('button');
  // The cards say it themselves, as with the keys.
  if (button && !button.closest('#cards'))
    mark(button.id === 'leave' || button.id === 'pauseLeave' ? 'cancel' : 'accept', button);
});

// For `pnpm ver`. Vite replaces MODE with a constant, so the production build drops this block (check-build.mjs).
if (import.meta.env.MODE !== 'production') {
  const show = (): void =>
    void Object.assign(window, {
      __ce: {
        view,
        parts,
        get sound() {
          return sound;
        },
        get game() {
          return game;
        },
      },
    });
  // The tools find all of it here, but for those that look at how it arrives.
  if (location.hash === '#partes') show();
  else void parts.load().then(show);
}
