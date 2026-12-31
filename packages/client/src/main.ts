import '@fontsource/jersey-15/latin-400.css';
import './style.css';
import type { ClientMessage } from '@ce/shared';
import { askEarly, codeLater, type Code, type CodeName } from './code.ts';
import type { Later } from './download.ts';
import { growAll } from './growth/living.ts';
import { keyName, type Action } from './input.ts';
import { $, OUTDATED, mark } from './page.ts';
import { MissingArt, View } from './render/view.ts';
import { savedSeat } from './seat.ts';
import type { Session } from './session.ts';
import { awaitGesture } from './sound/audio.ts';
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
const seat = savedSeat(),
  invitation = (new URLSearchParams(location.search).get('sala') ?? '').toUpperCase();
// An invitation to another room wins over the seat this tab had.
const returns = seat !== null && (!invitation || invitation === seat.code);
// Whoever goes back to a game does not stop at the menu.
if (returns) needed.forEach(askEarly);
const view = new View();
try {
  // Not before, or it would keep the menu waiting: over a slow network it takes as long as its drawings.
  await view.init($('#stage'), () => {
    if (!returns) needed.forEach(askEarly);
  });
} catch (cause) {
  $('#play').hidden = true;
  if (cause instanceof MissingArt)
    $('#unsupported').textContent = 'No se pudieron descargar los dibujos. Revisa tu red y recarga la página.';
  $('#unsupported').hidden = false;
  throw cause;
}
/** All that is needed to play, which arrives right after the menu. */
let session: Session | null = null;
let LocalLink: Code['solo']['LocalLink'] | null = null;
/** The server no longer has something of this version. */
let outdated = false;

const nameInput = $<HTMLInputElement>('#name'),
  codeInput = $<HTMLInputElement>('#code');
nameInput.value = localStorage.getItem('ce:name') ?? '';
// What was written, so that it is still there after a reload.
const WRITTEN = 'ce:code';
codeInput.value = invitation || (sessionStorage.getItem(WRITTEN) ?? '');
codeInput.oninput = () => sessionStorage.setItem(WRITTEN, codeInput.value);

function setBusy(busy: boolean): void {
  for (const b of document.querySelectorAll<HTMLButtonElement>('#play button')) b.disabled = busy;
}

function fail(text: string): void {
  $('#status').textContent = '';
  $('#error').textContent = text;
  mark('fail', $('#error'));
  setBusy(false);
}

function noticeNewVersion(): void {
  if (outdated) return;
  outdated = true;
  // Now there is nothing to lose. Whoever plays all the same is told again there.
  if (!session?.isBusy)
    $('#status').textContent = 'Hay una versión nueva del juego. Recarga la página para jugar con ella.';
  session?.noticeNewVersion();
}
view.later.onGone = noticeNewVersion;

/**
 * Whatever could not be brought before, a limited number of times more. The browser does not always know that the
 * network is back, so it is also said whenever the game or its connection shows that it may be worth it.
 */
function askAgain(): void {
  void solo.load();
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

/**
 * One step after another, and in between the menu moves. Not one in each frame, because a page that nobody looks at has
 * none, nor with a timer, which `pnpm ver` stops.
 */
async function inTurns<T>(steps: Generator<unknown, T>): Promise<T> {
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
    await new Promise((resolve) => {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = resolve;
      port2.postMessage(null);
    });
  }
}

const openVolume = setUpVolume(() => session?.controls.enabled ?? false);
const play = codeLater({
  async play({ Cast, Hud, growLimbs, openSession }) {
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
    // Without waiting for a game: whoever plays finds them all here, and a version published from then on takes away
    // nothing that this one needs.
    void solo.load();
    void session.parts.load();
  },
});
/** Only whoever plays alone waits for it. It comes by itself, so that it also works if the network goes away later. */
const solo = codeLater({
  solo(part) {
    ({ LocalLink } = part);
  },
});
play.onGone = solo.onGone = noticeNewVersion;
// Once the menu has been drawn. It has been on its way since the drawings of the menu arrived.
requestAnimationFrame(() => setTimeout(() => void play.load(), 0));

/** Tries once more to go back to the game of this tab, if it could not be and nobody has asked for anything else. */
let goBack: (() => void) | null = null;
/** How many times the player has asked for a game. Only the last one counts. */
let wishes = 0;
/** At once if what it needs is here. Otherwise the player sees that it is on its way, and it starts by itself. */
function start(
  needs: readonly Pick<Later<CodeName>, 'isDone' | 'hurry'>[],
  begin: () => void,
  returning = false,
): void {
  const wish = ++wishes;
  goBack = null;
  const isReady = (): boolean => needs.every(({ isDone }) => isDone);
  if (isReady()) {
    begin();
    return;
  }
  // It can take a while: the player may prefer to start something else.
  $('#error').textContent = '';
  $('#status').textContent = returning ? 'Volviendo a tu partida…' : 'Cargando la partida…';
  void Promise.all(needs.map((one) => one.hurry())).then(() => {
    if (wish !== wishes) return;
    if (isReady()) begin();
    else if (outdated) fail(OUTDATED);
    else {
      if (returning) goBack = () => start(needs, begin, true);
      fail(
        returning
          ? 'No se pudo cargar la partida. Revisa tu red y recarga la página para volver a tu sitio.'
          : 'No se pudo cargar la partida. Revisa tu red y prueba otra vez.',
      );
    }
  });
}
function online(first: ClientMessage): void {
  const enter = (): void => {
    sessionStorage.removeItem(WRITTEN);
    session!.online(first);
  };
  start([play], enter, first.t === 'resume');
}

function playerName(): string {
  const name = nameInput.value.trim() || 'Pastor';
  localStorage.setItem('ce:name', name);
  return name;
}
$('#solo').onclick = () => {
  const name = playerName();
  start([play, solo], () => session!.alone(new LocalLink!(), name));
};
$('#create').onclick = () => online({ t: 'create', name: playerName() });
$('#play').onsubmit = (e) => {
  e.preventDefault();
  const room = codeInput.value.trim().toUpperCase();
  if (room.length === 4) {
    const own = savedSeat();
    // Whoever still has a seat there would take up two.
    online(own?.code === room ? { t: 'resume', ...own } : { t: 'join', name: playerName(), code: room });
  } else {
    fail('El código tiene 4 caracteres.');
    codeInput.focus();
  }
};
if (returns) online({ t: 'resume', ...seat });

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
  if (session?.game) session.game.frame(dt);
  else view.render(dt, null);
  growAll(dt);
  frames++;
  if (showsFps && now - since >= 1000) {
    session?.hud.stats(`${Math.round((frames * 1000) / (now - since))} fps`);
    frames = 0;
    since = now;
  }
}
requestAnimationFrame(loop);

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
  if (location.hash === '#partes') show();
  else
    void play
      .load()
      .then(() => Promise.all([solo.load(), session!.parts.load()]))
      .then(show);
}
