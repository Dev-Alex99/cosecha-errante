import {
  BIOMES,
  Difficulty,
  Leg,
  Phase,
  isLastStretch,
  type BiomeId,
  type ClientMessage,
  type ErrorReason,
  type RosterEntry,
  type RunState,
  type ServerMessage,
} from '@ce/shared';
import type { Cards } from './cards.ts';
import { waitingFor, type Choice, type Waiting } from './choices.ts';
import { codeLater, type Code } from './code.ts';
import { Coming } from './coming.ts';
import { lostText } from './alerts.ts';
import { DIFFICULTIES, DifficultyChoice } from './difficulty.ts';
import { Game } from './game.ts';
import type { Hud } from './hud.ts';
import { Controls, isKey, isPressed } from './input.ts';
import { RemoteLink, gamesUrl, type Link } from './net.ts';
import { onlyKnownRun } from './known.ts';
import { OurVillage } from './our-village.ts';
import { $, OUTDATED, mark } from './page.ts';
import { setUpPause } from './pause.ts';
import type { Cast } from './render/cast.ts';
import type { View } from './render/view.ts';
import type { LocalLink } from './solo.ts';
import { hush, toggleMute } from './sound/audio.ts';
import type { Library } from './sound/library.ts';
import type { OfferedId } from './entities/gifts.ts';
import { addCards } from './entities/index.ts';
import { DAWN_LASTS, WON_NEWS } from './entities/pass.ts';
import { tourOf } from './tour.ts';
import { Reserve } from './reserve.ts';
import { stillAsked } from './upgrades.ts';

const ERRORS: Record<ErrorReason, string> = {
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
const SEAT_IS_GONE = 'Tu asiento ya no está. Prueba a entrar con el código o crea otra sala.';

/** What the menu gives to whoever plays from it. */
export interface Menu {
  view: View;
  cast: Cast;
  hud: Hud;
  /** Its buttons do nothing meanwhile. */
  setBusy: (busy: boolean) => void;
  /** What was asked for could not be. */
  fail: (text: string) => void;
  /** Asks again for whatever could not be brought. */
  askAgain: () => void;
  /** The server no longer has something. */
  onGone: () => void;
  openVolume: () => void;
}

/**
 * The games of this page, from when one is asked for until the player leaves: rooms, windows and everything of the
 * interface but the menu. Its code travels apart: see `parts/play.ts`.
 */
export function openSession(menu: Menu) {
  const { view, cast, hud, fail, setBusy, askAgain } = menu;
  const controls = new Controls($('#stage'), (x, y) => view.screenToWorld(x, y));
  view.below = hud.below;
  const lobby = $<HTMLDialogElement>('#lobby'),
    pause = $<HTMLDialogElement>('#pause'),
    volume = $<HTMLDialogElement>('#volume'),
    sure = $<HTMLDialogElement>('#sure');

  let game: Game | null = null;
  let current: Link | null = null;
  let roster: RosterEntry[] = [];
  let run: RunState | null = null,
    /** Of it, what this version knows. */
    known: ReturnType<typeof onlyKnownRun> | null = null;
  let playing = false;
  /** Whether what the player asks for arrives. */
  let connected = true;
  /** Whether there is a newer version of the game and the player has not been told while playing. */
  let untold = false;
  let me = -1,
    code = '',
    token = '';
  const village = new OurVillage(
    () => ({ run, me, token, alone: code === '', latest: game?.latest, playing }),
    (text, seconds) => hud.advise(text, seconds),
  );

  /** Of the window with the results, which waits for the sun to come up. */
  let sunrise = 0;
  function showLobby(phase: number, falls = 0): void {
    const solo = code === '',
      before = playing;
    playing = phase === Phase.Playing;
    clearTimeout(sunrise);
    // It ended while this player looked at the menu.
    if (!playing) for (const menu of [volume, pause, cards]) menu?.close();
    attend();
    if (phase === Phase.Playing) {
      askAgain();
      sure.close();
      if (lobby.open) mark('close', lobby);
      lobby.close();
      return;
    }
    // Whoever has lived the last night sees how it ends.
    if (phase === Phase.Won && before && !document.hidden) {
      const [text, seconds, word] = WON_NEWS;
      const say = (): void => {
        hud.banner(text, seconds, word);
        sunrise = window.setTimeout(showLobby, DAWN_LASTS, phase);
      };
      if (falls === 0) return say();
      hud.banner('', 0);
      sunrise = window.setTimeout(say, falls * 1000);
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
            `${solo ? 'Superaste' : 'Superaron'} las tres etapas, y la bestia cruza el último paso.\n${kills}`,
            'Otra travesía',
          ]
        : phase === Phase.Lost
          ? [
              'La bestia cayó',
              `${lostText(game?.latest ?? null, solo, game?.where.stretch)}\n${kills}`,
              'Intentar de nuevo',
            ]
          : solo
            ? [
                run?.resumes ? 'Tu viaje te espera' : 'Jugar solo',
                `${village.leftBefore}${run?.resumes ? '' : 'Elige cómo quieres la travesía.'}`,
                run?.resumes ? 'Seguir el viaje' : 'Zarpar',
              ]
            : [
                `Sala ${code}`,
                `${village.leftBefore}Comparte el código o este enlace:\n${new URL(`?sala=${code}`, location.href).href}\n\n${roster.length} de 4: ${roster.map((r) => r.name).join(', ')}`,
                run?.resumes ? 'Seguir el viaje' : 'Zarpar',
              ];
    $('#lobbyTitle').textContent = title;
    $('#lobbyText').textContent = text;
    $('#go').textContent = go;
    $('#anew').hidden = !(phase === Phase.Lobby && run?.resumes && run.leader === me);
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
    if (!untold || !controls.enabled || volume.open) return;
    untold = false;
    hud.untold = 'Hay una versión nueva del juego. Recarga la página al terminar la partida.';
  }

  /** What has been asked for and the server has not given yet. */
  let asked: OfferedId | null = null;
  /** Null until its part of the code arrives. Until then the corner says what waits, and the key does nothing. */
  let cards: Cards<Choice> | null = null,
    choosing: Code['choices'] | null = null;
  const table = {
    icons: hud.icons,
    listens: () => controls.enabled && !volume.open,
    landOf: (land: BiomeId) => hud.map?.land(land),
    nameOf: (id: number) => roster.find((r) => r.id === id)?.name ?? 'otro jugador',
    onTake(taken: Choice) {
      if ('boon' in taken) current?.send({ t: 'boon', ...taken });
      else if ('road' in taken) current?.send({ t: 'road', ...taken });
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
  };
  controls.over = $('#cards');
  controls.choosesElse = (choice) => !volume.open && (cards?.choose(choice) ?? false);
  /** The run as the rest of the screen shows it, a little after the news of it. */
  let seen: RunState | null = null;
  function showChoices(): void {
    if (!seen) return;
    const waiting = waitingFor(seen, me, asked, playing);
    if (choosing) cards?.offer(choosing.handsOf(seen, me, waiting));
    tellChoices(waiting);
  }
  /** At the corner, what waits, and which one the key is for. */
  function tellChoices(waiting?: Waiting): void {
    if (!seen) return;
    const { standing, council, crossroads } = waiting ?? waitingFor(seen, me, asked, playing);
    const next = cards?.next;
    // Also while what was asked for has not arrived: the picture flies to where the row is going to be.
    hud.sap(standing, next !== 'shell' && next !== 'road');
    hud.agree(council, crossroads, next);
  }

  const choice = new DifficultyChoice((difficulty) => current?.send({ t: 'difficulty', difficulty }));
  /** Who chooses comes with the run, and their name, with the list of players. */
  function showDifficulty(): void {
    if (!run) return;
    const mine = run.leader === me && !run.resumes,
      name = roster.find(({ id }) => id === run?.leader)?.name ?? 'otro jugador';
    const who = run.resumes ? 'la de este viaje' : code === '' ? '' : mine ? 'la eliges tú' : `la elige ${name}`;
    choice.show(run.difficulty, mine, who);
    $('#difficulty').classList.toggle('fixed', run.resumes);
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
    const next = (latest = new Game(link, view, cast, hud, controls));
    if (States) next.states = new States();
    next.journey = journey;
    next.gainOf = choosing?.gainOf ?? null;
    next.onPhase = (phase, falls) => {
      village.note();
      showLobby(phase, falls);
      showChoices();
    };
    next.onStep = (s, turns) => {
      if (known) coming.step(s, BIOMES[known.biome].boss, isLastStretch(known));
      if (turns) askAgain();
    };
    next.onRun = (now) => {
      seen = now;
      hud.ready = new Set(now.players.flatMap(({ id, ready }) => (ready ? id : [])));
      asked = stillAsked(now, me, asked);
      showChoices();
    };
    link.onMessage = (m: ServerMessage) => {
      if (m.t === 'welcome') {
        ({ id: me, token } = m);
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
        known = onlyKnownRun(run);
        next.updateRun(run);
        showDifficulty();
        village.note();
        if (next.latest?.phase === Phase.Lobby) showLobby(Phase.Lobby);
      } else if (m.t === 'village') village.hear(m);
      else {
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
    $('#anew').onclick = () => {
      $('#sureText').textContent = village.otherJourney;
      sure.showModal();
      mark('open', sure);
    };
    $('#sureGo').onclick = () => {
      sure.close();
      link.send({ t: 'anew' });
    };
    open();
  }

  /** What the menu over a game says. Without a connection the server cannot be told that somebody leaves. */
  function describePause(): void {
    const difficulty = `Dificultad ${DIFFICULTIES[run?.difficulty ?? Difficulty.Normal].name.toLowerCase()}`;
    hud.map?.copy($('#pauseMap'));
    const alone = current?.waits;
    $('#pauseTitle').textContent = alone ? 'Pausa' : 'La partida sigue';
    $('#pauseText').textContent = alone
      ? `${difficulty}.\nLa partida te espera. ${village.ifYouGo}`
      : `Sala ${code} · ${difficulty}.\n${
          connected
            ? 'Mientras miras este menú no te mueves y pueden herirte. Si sales, dejas tu sitio libre.'
            : 'Sin conexión no se puede avisar a la sala: si sales, tu sitio puede tardar en quedar libre.'
        }`;
    const { wayBack } = village;
    $('#pauseVillage').textContent = wayBack;
    $('#pauseVillage').hidden = wayBack === '';
  }

  /** While there is one, nothing the player asks for can arrive. The dialogs cover the screen, so they show it too. */
  function connectionNotice(text: string): void {
    connected = text === '';
    hud.notice(text);
    for (const el of document.querySelectorAll('.connection')) el.textContent = text;
    $<HTMLButtonElement>('#go').disabled = !connected;
    describePause();
  }

  function leave(): void {
    for (const button of document.querySelectorAll<HTMLButtonElement>('#leave, #pauseLeave')) button.disabled = true;
    void current?.leave().then(() => (location.href = location.pathname));
  }
  /** At the village: this player wants the beast to go on, or not any more. */
  function toggleReady(): void {
    const mine = seen?.players.find(({ id }) => id === me);
    if (mine && game?.latest?.leg === Leg.Village) current?.send({ t: 'ready', ready: !mine.ready });
  }
  $('#leave').onclick = leave;
  lobby.addEventListener('cancel', (e) => e.preventDefault());
  addEventListener('keydown', (e) => {
    if (isPressed('ready', e) && controls.enabled) toggleReady();
    if (isKey('mute', e.code) && controls.enabled) hud.banner(toggleMute() ? 'Sonido apagado' : 'Sonido encendido', 1);
  });

  /** What makes the sounds of the game, and the last game that somebody asked for, which may not have started. */
  let sound: ReturnType<Code['sound']['startSound']> | null = null,
    States: Code['sound']['StateSounds'] | null = null,
    /** The sounds that come with other parts, which may arrive before what makes them. */
    ofParts: Parameters<Library['add']>[] = [],
    journey: Code['pass'] | null = null,
    /** The flowers of the cards, which may arrive before them. */
    bloom: Parameters<Cards<Choice>['adorn']>[0] | null = null,
    latest: Game | null = null;
  const addSounds = (...theirs: Parameters<Library['add']>): void => {
    ofParts.push(theirs);
    sound?.library.add(...theirs);
  };
  /** What each part of the code is for, when it arrives. */
  const parts = codeLater({
    outlines: ({ plainClips }) => view.assets.addPlain(plainClips()),
    sound({ startSound, StateSounds, showVolumes }) {
      sound = startSound();
      sound.library.later.onGone = menu.onGone;
      for (const theirs of ofParts) sound.library.add(...theirs);
      States = StateSounds;
      if (latest) latest.states = new StateSounds();
      showVolumes(sound.player);
    },
    letters({ Title, Bloom }) {
      hud.title = new Title($('#title'));
      bloom = (i) => new Bloom(i);
      cards?.adorn(bloom);
    },
    choices(part) {
      choosing = part;
      cards = new part.Cards<Choice>(table);
      if (bloom) cards.adorn(bloom);
      hud.iconOf = part.iconOf;
      if (latest) latest.gainOf = part.gainOf;
      view.addWorks(part);
      showChoices();
    },
    map({ JourneyMap }) {
      hud.map = new JourneyMap($('#journey'));
    },
    async lands(part) {
      await view.addLands(part);
      view.countries!.onGone = menu.onGone;
    },
    waking: (part) => view.addWaking(part),
    pass(part) {
      journey = part;
      if (latest) latest.journey = part;
      view.addPass(part);
    },
    village(part) {
      view.addVillage(part);
      addSounds('village', part.made);
    },
    boss(part) {
      addCards(part.cards);
      view.addBosses(part);
      addSounds('boss', part.made);
    },
    fury(part) {
      addCards(part.cards);
      view.addFury(part);
      addSounds('fury', part.made);
    },
    ember(part) {
      addCards(part.cards);
      addSounds('ember', part.made);
    },
    hunger(part) {
      addCards(part.cards);
      addSounds('hunger', part.made);
    },
  });
  parts.onGone = menu.onGone;
  const reserve = new Reserve(menu.onGone);
  /** What the way of the beast needs, before it gets there. */
  const coming = new Coming(({ code, drawings }) => {
    const here = Promise.all([parts.want(code), view.later.want(drawings)]);
    // The files of a room are in its server for as long as it lasts, unless the page came from another one.
    if (current?.waits || import.meta.env.VITE_SERVIDOR) void here.then(() => reserve.fill());
  });

  setUpPause({
    canOpen: () => controls.enabled && !volume.open,
    describe: describePause,
    openVolume: menu.openVolume,
    leave,
    onChange: attend,
  });

  addEventListener('resize', () => hud.fit());

  return {
    hud,
    controls,
    parts,
    get game() {
      return game;
    },
    get sound() {
      return sound;
    },
    /** Whether the player has asked for a game, which may not have started. */
    get isBusy() {
      return current !== null;
    },
    noticeNewVersion() {
      untold = true;
      attend();
    },
    /** In a room of the server. */
    online(first: ClientMessage): void {
      const link = new RemoteLink(gamesUrl(location.href, import.meta.env.VITE_SERVIDOR));
      // Browsers freeze the page they leave, with its connection open, in case the player goes back to it.
      addEventListener('pagehide', () => {
        village.note();
        link.disconnect();
      });
      connect(link, () => link.open(first), first.t === 'resume');
    },
    /** Without a server. */
    alone(link: LocalLink, name: string): void {
      if (import.meta.env.MODE !== 'production') link.guide = tourOf(location.search);
      addEventListener('pagehide', () => link.putAway());
      connect(link, () => link.open(name));
      askDifficulty(link);
    },
  };
}
export type Session = ReturnType<typeof openSession>;
