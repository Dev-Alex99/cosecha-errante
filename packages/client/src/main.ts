import './font/font.css';
import fontLicence from './font/OFL.txt?url';
import './style.css';
import type { ClientMessage } from '@ce/shared';
import { askEarly, codeLater, type Code } from './code.ts';
import { WITH_MENU, WITH_THE_SCENE, type CodeName } from './coming.ts';
import type { Later } from './download.ts';
import { growAll } from './growth/living.ts';
import { keyName, type Action } from './input.ts';
import { setUpMenu } from './menu.ts';
import { $, OUTDATED, mark, openDialog, turn } from './page.ts';
import { MissingArt, View } from './render/view.ts';
import { Prologue, isNew, type Film } from './prologue.ts';
import { isGone, leaveWish, takeWish, type Wish } from './renewal.ts';
import { keyTo, savedSeat } from './seat.ts';
import type { Session } from './session.ts';
import { awaitGesture } from './sound/audio.ts';
import { ofBrowser, ofTab } from './storage.ts';
import { describeVillage, forgetVillage, knownVillages, plainCode, spelled, type KnownVillage } from './villages.ts';
import { setUpVolume } from './volume.ts';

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
/** The code without which nobody plays, or plays alone. */
const needed = ['play', 'solo'] as const;
/** The page has just been reloaded for a newer version, and this is what was asked for. */
const renewed = takeWish();
const seat = savedSeat(),
  asked = new URLSearchParams(location.search),
  /** To the village of a group. After the `#`, so that its code is in no list of the addresses that are asked for. */
  toVillage = (): string => new URLSearchParams(location.hash.slice(1)).get('pueblo') ?? '',
  /** To there, or to a room. */
  invitation = plainCode(toVillage() || (asked.get('sala') ?? ''));
// Going from one address to another that only has another end does not load the page.
addEventListener('hashchange', () => {
  if (toVillage()) location.reload();
});
// An invitation to another room wins over the seat this tab had.
const returns = !renewed && seat !== null && (!invitation || invitation === seat.code);
// Whoever goes back to a game does not stop at the menu.
if (returns || renewed) needed.forEach(askEarly);
/** All that is needed to play, which arrives right after the menu. */
let session: Session | null = null;

// Before the drawings: without them there is still something to read.
for (const [button, name] of [
  ['#openCredits', '#credits'],
  ['#openKeys', '#keys'],
  ['#openStory', '#story'],
]) {
  const dialog = $<HTMLDialogElement>(name);
  dialog.addEventListener('close', () => mark('close', dialog));
  $(button).onclick = () => openDialog(dialog);
}
// Also before them: what comes later would move what can already be pressed.
const nameInput = $<HTMLInputElement>('#name'),
  codeInput = $<HTMLInputElement>('#code');
nameInput.value = ofBrowser.read('ce:name') ?? '';
// What was written, so that it is still there after a reload.
const WRITTEN = 'ce:code';
codeInput.value = invitation || (ofTab.read(WRITTEN) ?? '');
codeInput.oninput = () => ofTab.write(WRITTEN, codeInput.value);

function setBusy(busy: boolean): void {
  for (const b of document.querySelectorAll<HTMLButtonElement>('#play button')) b.disabled = busy;
}

/** Those that do not take the room of the rest of the menu. */
const VILLAGES_SHOWN = 3;
/** One where this browser has played: what opens it where it was left, and what takes it away from the list. */
function villageRow(village: KnownVillage, isLatest: boolean, again: () => void): HTMLElement {
  const row = document.createElement('div'),
    button = document.createElement('button'),
    code = document.createElement('b'),
    line = document.createElement('small'),
    away = document.createElement('button');
  row.className = 'village';
  button.type = 'button';
  code.textContent = `${isLatest ? 'Seguir: ' : ''}Pueblo ${spelled(village.code)}`;
  line.textContent = describeVillage(village);
  button.append(code, line);
  button.onclick = () => ask({ room: village.code });
  away.type = 'button';
  away.className = 'away';
  away.textContent = 'Quitar';
  away.ariaLabel = `Quitar el pueblo ${spelled(village.code)} de este navegador`;
  away.onclick = () => {
    // With the first one it only asks: nobody else may have the code written.
    if (away.dataset.sure) {
      forgetVillage(village.code);
      return again();
    }
    away.dataset.sure = 'yes';
    away.textContent = '¿Seguro?';
    away.ariaLabel = '¿Seguro? Sin el código no se puede volver a ese pueblo';
  };
  row.append(button, away);
  return row;
}
/** The last one before anything else, as whoever has a village comes to go on with it, and the rest after what is new. */
function showVillages(shown = VILLAGES_SHOWN): void {
  const all = knownVillages(),
    rows = all.slice(0, shown).map((one, i) => villageRow(one, i === 0, () => showVillages(shown)));
  $('#menu').classList.toggle('short', all.length > 0);
  $('#menu').classList.remove('awaits');
  $('#latest').replaceChildren(...rows.splice(0, 1));
  $('#villages').replaceChildren(...rows);
  if (all.length <= shown) return;
  const rest = document.createElement('button');
  rest.type = 'button';
  rest.textContent = `Ver otros ${all.length - shown}`;
  rest.onclick = () => showVillages(Infinity);
  $('#villages').append(rest);
}
showVillages();
const LOADING = 'Cargando la partida…';
/** What starts a game and was pressed before it could answer: it does as soon as it can. */
let pressed: HTMLElement | null = null;
const STARTS = '#solo, #create, #join, .village button:not(.away)';
function keepPress(e: Event): void {
  const button = (e.target as Element).closest<HTMLElement>(STARTS);
  if (!button) return;
  e.preventDefault();
  e.stopPropagation();
  pressed = button;
  $('#status').textContent = LOADING;
}
$('#play').addEventListener('click', keepPress, true);

// Wherever the font goes, its licence goes with it.
$<HTMLAnchorElement>('#fontLicence').href = fontLicence;
const openVolume = setUpVolume(() => session?.controls.enabled ?? false);

const view = new View(),
  prologue = new Prologue(view);
/** Milliseconds after which whoever has opened the page is already reading the menu, and nothing takes it away. */
const READS = 2000;
/** What there is to see for so long, or nothing yet. Over a slow network the page is read long before this runs. */
function isRead(): boolean {
  const [painted] = performance.getEntriesByName('first-contentful-paint');
  return painted !== undefined && performance.now() - painted.startTime > READS;
}
/** The scene that opens the game, which whoever comes to play with somebody does not wait for. */
const tells =
  !returns &&
  !renewed &&
  !invitation &&
  isNew() &&
  !isRead() &&
  // The tools open the game without it, but for those that look at it.
  (import.meta.env.MODE !== 'ver' || location.hash === '#escena');
/** All that the scene is asked to is here. */
let built = (): void => {};
const isBuilt = new Promise<void>((resolve) => (built = resolve));
// From now on, and not when there is a picture: the menu would be seen for a moment, and what is not seen can be skipped.
if (tells) prologue.tell((signal) => isBuilt.then(() => bringScene(signal)));
/** Nobody looks at an empty page for longer. The scene is left for the next time. */
const soon = setTimeout(() => prologue.leave(), READS);
try {
  // Not before, or it would keep the menu waiting: over a slow network it takes as long as its drawings.
  await view.init($('#stage'), () => {
    if (!returns && !renewed) needed.forEach(askEarly);
  });
  clearTimeout(soon);
} catch (cause) {
  prologue.leave();
  $('#play').hidden = true;
  if (cause instanceof MissingArt)
    $('#unsupported').textContent = 'No se pudieron descargar los dibujos. Revisa tu red y recarga la página.';
  $('#unsupported').hidden = false;
  throw cause;
}
/** The scene that opens the game takes something of these two. */
let playPart: Code['play'] | null = null,
  soloPart: Code['solo'] | null = null;
/** The server no longer has something of this version. */
let outdated = false;

function fail(text: string): void {
  $('#status').textContent = '';
  $('#error').textContent = text;
  mark('fail', $('#error'));
  setBusy(false);
  // One of them may not be there any more.
  showVillages();
  $('#error').scrollIntoView({ block: 'nearest' });
}

function noticeNewVersion(): void {
  if (outdated) return;
  outdated = true;
  // Whoever plays all the same is told again there.
  if (!session?.link)
    $('#status').textContent = renewed ? OUTDATED : 'Hay una versión nueva del juego. Se cargará al empezar.';
  session?.noticeNewVersion();
}
view.later.onGone = noticeNewVersion;

/**
 * Whatever could not be brought before, a limited number of times more. The browser does not always know that the
 * network is back, so it is also said whenever the game or its connection shows that it may be worth it.
 */
function askAgain(): void {
  void solo.load();
  if (woken) void pad.hurry();
  void session?.parts.load();
  void view.later.load();
  void view.countries?.load();
  void session?.sound?.library.later.load();
}
addEventListener('online', () => {
  if (session?.game) askAgain();
  else if (goBack) goBack();
  else void play.load();
});

/** One step after another, and in between the menu moves. */
async function inTurns<T>(steps: Generator<unknown, T>): Promise<T> {
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
    await turn();
  }
}

const play = codeLater({
  async play(part) {
    const { Cast, Hud, growLimbs, openSession } = (playPart = part);
    const limbs = await inTurns(growLimbs());
    session = openSession({
      view,
      cast: view.addCast(Cast),
      hud: new Hud(view.assets, limbs),
      setBusy,
      fail,
      askAgain,
      onGone: noticeNewVersion,
      openVolume,
    });
    if (outdated) session.noticeNewVersion();
    // Without waiting for a game. The rest is asked for in it: see coming.ts.
    void solo.load();
    void session.parts.want(prologue.isTold ? WITH_THE_SCENE : WITH_MENU);
  },
});
/** Only whoever plays alone waits for it. It comes by itself, so that it also works if the network goes away later. */
const solo = codeLater({
  solo(part) {
    soloPart = part;
  },
});
play.onGone = solo.onGone = noticeNewVersion;
// Once the menu has been drawn. It has been on its way since the drawings of the menu arrived.
requestAnimationFrame(() => setTimeout(() => void play.load(), 0));

/** Tries once more to go back to the game of this tab, if it could not be and nobody has asked for anything else. */
let goBack: (() => void) | null = null;
/** Goes to the newer version, if there is one, and on with what was asked for. Only once: that one may not be whole. */
function renew(wish: Wish | null): boolean {
  if (!wish || renewed || !outdated) return false;
  leaveWish(wish);
  location.reload();
  return true;
}
/** How many times the player has asked for a game. Only the last one counts. */
let wishes = 0;
/**
 * As soon as what it needs is here. Meanwhile the player sees that it is on its way, and it starts by itself. In a newer
 * version, if there is one: a game of this one would lack whatever has not arrived. In the menu there is nothing to lose.
 * `wish`: null for whoever returns to their game, which a reload does by itself.
 */
function start(
  needs: readonly Pick<Later<CodeName>, 'isDone' | 'hurry'>[],
  begin: () => void,
  wish: Wish | null,
): void {
  const mine = ++wishes;
  goBack = null;
  const returning = wish === null;
  const isReady = (): boolean => needs.every(({ isDone }) => isDone);
  const enter = (): void => {
    // Somebody may be looking at the scene while what was asked for arrives.
    prologue.leave();
    begin();
  };
  if (returning && isReady()) {
    enter();
    return;
  }
  // It can take a while: the player may prefer to start something else.
  $('#error').textContent = '';
  $('#status').textContent = returning ? 'Volviendo a tu partida…' : LOADING;
  const code = Promise.all(needs.filter(({ isDone }) => !isDone).map((one) => one.hurry()));
  void (async () => {
    // Meanwhile the code may have found it out: what it says stays, whatever comes from here.
    if (wish && !renewed && !outdated && (await isGone(import.meta.url))) outdated = true;
    if (mine !== wishes || renew(wish)) return;
    await code;
    if (mine !== wishes || (!isReady() && renew(wish))) return;
    if (isReady()) enter();
    else if (outdated) fail(OUTDATED);
    else {
      if (returning) goBack = () => start(needs, begin, null);
      fail(
        returning
          ? 'No se pudo cargar la partida. Revisa tu red y recarga la página para volver a tu sitio.'
          : 'No se pudo cargar la partida. Revisa tu red y prueba otra vez.',
      );
    }
  })();
}
function online(first: ClientMessage, wish: Wish | null): void {
  const enter = (): void => {
    ofTab.erase(WRITTEN);
    session!.online(first);
  };
  start([play], enter, wish);
}

function playerName(): string {
  const name = nameInput.value.trim() || 'Pastor';
  ofBrowser.write('ce:name', name);
  return name;
}
function ask(wish: Wish): void {
  if (wish === 'solo') {
    const name = playerName();
    start([play, solo], () => session!.alone(new soloPart!.LocalLink(), name), wish);
  } else if (wish === 'create') online({ t: 'create', name: playerName() }, wish);
  else {
    // It can also be the code of a village, where this browser may remember the seat.
    const { room } = wish,
      own = savedSeat(),
      before = knownVillages().find(({ code }) => code === room);
    // Whoever still has a seat there would take up two.
    if (own?.code === room) return online({ t: 'resume', ...own }, null);
    const { seat, token } = before ?? { token: keyTo(room) };
    online({ t: 'join', name: playerName(), code: room, seat, token }, wish);
  }
}
$('#solo').onclick = () => ask('solo');
$('#create').onclick = () => ask('create');
$('#play').onsubmit = (e) => {
  e.preventDefault();
  const room = plainCode(codeInput.value);
  if (/[01OI]/.test(room)) fail('Ningún código lleva 0, 1, O ni I. Revisa si es otra letra u otro número.');
  else if (room.length === 4 || room.length === 8) ask({ room });
  else {
    fail('El código de una sala tiene 4 caracteres, y el de un pueblo, 8.');
    codeInput.focus();
  }
};
$('#play').removeEventListener('click', keepPress, true);
if (returns) online({ t: 'resume', ...seat }, null);
else if (renewed) ask(renewed);
(pressed as HTMLElement | null)?.click();

/** Browsers tell of a gamepad when somebody presses one of its buttons. Until then, nothing of it travels. */
let woken: Gamepad | null = null;
const pad = codeLater({
  gamepad: ({ startPads }) => startPads({ view, prologue, session: () => session, woken: woken! }),
});
pad.onGone = noticeNewVersion;
// Somebody has it in their hands, and nothing of what they press does anything until then.
addEventListener('gamepadconnected', (e) => {
  woken ??= e.gamepad;
  void pad.hurry();
});

let scene: Code['entrance'] | null = null;
const entrance = codeLater({
  entrance(part) {
    scene = part;
  },
});
async function bringScene(signal: AbortSignal): Promise<Film | null> {
  if (signal.aborted) return null;
  await Promise.all([play.load(), entrance.load()]);
  // The game that has been asked for may already be on its way.
  if (signal.aborted || !scene || !session || session.link || !playPart) return null;
  return scene.openScene({ view, session, play: playPart, solo: () => solo.load().then(() => soloPart), signal });
}
$('#openScene').onclick = () => prologue.tell(bringScene);
built();

const fitMenu = setUpMenu();
// With the tab hidden, browsers give few frames or none. What that means for the game is decided in `Game.frame`.
const showsFps = new URLSearchParams(location.search).has('fps');
let last = performance.now(),
  frames = 0,
  since = last;
function loop(now: number): void {
  // First of all: whatever fails in a frame costs that one, and is told, but the game goes on.
  requestAnimationFrame(loop);
  // The first one can say an hour from before all this was loaded.
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
  last = now;
  if (session?.game) session.game.frame(dt);
  else if (!prologue.frame(dt)) view.render(dt, null);
  if (!prologue.isTold) fitMenu();
  growAll(dt);
  frames++;
  if (showsFps && now - since >= 1000) {
    session?.hud.stats(`${Math.round((frames * 1000) / (now - since))} fps`);
    frames = 0;
    since = now;
  }
}
requestAnimationFrame(loop);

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
        prologue,
        get parts() {
          return [play, solo, ...(session ? [session.parts] : [])];
        },
        get sound() {
          return session?.sound ?? null;
        },
        get game() {
          return session?.game ?? null;
        },
      },
    });
  // The tools find all of it here, but for those that look at how it arrives.
  if (location.hash === '#partes' || location.hash === '#escena') show();
  else
    void play
      .load()
      .then(() => Promise.all([solo.load(), entrance.load(), session!.parts.everything()]))
      .then(() => session!.sound?.library.add('entrance', scene!.made))
      .then(show);
}
