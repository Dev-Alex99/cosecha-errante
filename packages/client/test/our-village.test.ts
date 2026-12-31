import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Building, Leg, Phase, RUINS, World, runState, type RunState, type Snapshot } from '@ce/shared';
import { OurVillage, SAY_AFTER_MS, type Knows } from '../src/our-village.ts';
import { knownVillages } from '../src/villages.ts';

let stored: Map<string, string>;
beforeEach(() => {
  vi.useFakeTimers();
  stored = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, text: string) => void stored.set(key, text),
  });
  vi.stubGlobal('location', { href: 'https://juego.example/?sala=ABCD', pathname: '/' });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const CODE = 'ABCDEFGH';
function playing() {
  const said: string[] = [],
    run: RunState = runState(new World(3), 0);
  const knows: Knows = { run, me: 2, token: 'f00d', alone: false, latest: null, playing: true };
  const hud = { free: true };
  const village = new OurVillage(
    () => knows,
    (text) => {
      if (hud.free) said.push(text);
      return hud.free;
    },
  );
  /** Where the journey is, as what the server says. */
  const at = (leg: Leg, stretch = 0, change: Partial<RunState> = {}, phase: number = Phase.Playing): void => {
    knows.latest = { leg, phase } as Snapshot;
    knows.run = { ...run, stretch, ...change };
  };
  at(Leg.Village);
  return { village, knows, hud, said, at };
}

it('el código se dice cuando ya se ha leído que es el pueblo, y una sola vez', () => {
  const { village, hud, said } = playing();
  village.hear({ code: CODE, kept: true });
  vi.advanceTimersByTime(SAY_AFTER_MS - 1);
  expect(said).toEqual([]);
  hud.free = false;
  vi.advanceTimersByTime(12_000);
  expect(said).toEqual([]);
  hud.free = true;
  vi.advanceTimersByTime(1000);
  // On one line, whatever the browser does with a dash.
  expect(said).toEqual([expect.stringContaining('código ABCD\u2060-\u2060EFGH siguen')]);
  vi.advanceTimersByTime(60_000);
  village.hear({ code: CODE, kept: true });
  vi.advanceTimersByTime(60_000);
  expect(said).toHaveLength(1);
});

it('dice que no se ha guardado cada vez que pasa, y nada a quien ya no juega', () => {
  const { village, knows, hud, said } = playing();
  village.hear({ code: CODE, kept: true });
  village.hear({ code: CODE, kept: false });
  vi.advanceTimersByTime(60_000);
  // Only the last one waits.
  expect(said).toEqual([expect.stringContaining('El juego lo sigue intentando.')]);
  hud.free = false;
  village.hear({ code: CODE, kept: false });
  vi.advanceTimersByTime(SAY_AFTER_MS);
  knows.playing = false;
  vi.advanceTimersByTime(1000);
  Object.assign(knows, { playing: true });
  hud.free = true;
  vi.advanceTimersByTime(60_000);
  expect(said).toHaveLength(1);
});

it('a quien vuelve antes de empezar no le dice nada: ya lo ve en la sala', () => {
  const { village, knows, said, at } = playing();
  knows.playing = false;
  at(Leg.Village, 1, { resumes: true }, Phase.Lobby);
  village.hear({ code: CODE, kept: true });
  knows.playing = true;
  vi.advanceTimersByTime(60_000);
  expect(said).toEqual([]);
  expect(village.leftBefore).toContain('Queda una etapa.');
  at(Leg.Village, 0, { resumes: true }, Phase.Lobby);
  expect(village.leftBefore).toContain('Quedan 2 etapas.');
  at(Leg.Road, 0, {}, Phase.Lobby);
  expect(village.leftBefore).toBe('El pueblo sigue como quedó.\n');
  expect(playing().village.leftBefore).toBe('');
});

it('el navegador recuerda el asiento, las obras y en qué etapa sigue el viaje', () => {
  const { village, at } = playing();
  const next = (): number | null => {
    village.note();
    return knownVillages()[0].next;
  };
  village.note();
  expect(knownVillages()).toEqual([]);
  at(Leg.Village, 0, { village: { ...RUINS, works: { [Building.Granary]: { level: 2, given: [], relic: false } } } });
  village.hear({ code: CODE, kept: true });
  expect(knownVillages()).toMatchObject([{ code: CODE, seat: 2, token: 'f00d', levels: 2, next: 2 }]);
  at(Leg.Descent, 1);
  expect(next()).toBe(3);
  // On the road it goes on from the last village, and before the first one there is none.
  at(Leg.Road, 1);
  expect(next()).toBe(2);
  at(Leg.Road, 0);
  expect(next()).toBeNull();
  at(Leg.Village, 1, { resumes: true }, Phase.Lobby);
  expect(next()).toBe(3);
  for (const phase of [Phase.Won, Phase.Lost]) {
    at(Leg.Road, 1, {}, phase);
    expect(next()).toBeNull();
  }
});

it('en la pausa está cómo volver, y a quien juega solo se le dice qué pierde', () => {
  const { village, at } = playing();
  expect([village.wayBack, village.ifYouGo]).toEqual(['', 'Si sales, se pierde.']);
  village.hear({ code: CODE, kept: true });
  expect(village.wayBack).toContain('Pueblo ABCD-EFGH.');
  expect(village.wayBack).toContain('https://juego.example/#pueblo=ABCDEFGH');
  expect(village.ifYouGo).toContain('otro día sigues');
  at(Leg.Road, 0);
  expect(village.ifYouGo).toBe('Si sales, se pierde.');
});

it('la pausa no promete lo que no se ha podido guardar', () => {
  const { village } = playing();
  // There is no place for another village: whoever plays knows it, and why there is no code.
  village.hear({ code: '', kept: false });
  expect(village.wayBack).toContain('no se ha podido guardar');
  village.hear({ code: CODE, kept: false });
  expect(village.wayBack).toContain('ABCD-EFGH');
  expect(village.wayBack).toContain('Lo último todavía no se ha podido guardar.');
  village.hear({ code: CODE, kept: true });
  expect(village.wayBack).not.toContain('guardar');
  const alone = playing();
  alone.knows.alone = true;
  alone.village.hear({ code: '', kept: true });
  vi.advanceTimersByTime(60_000);
  expect(alone.said.splice(0)).toEqual([expect.stringContaining('se guarda en este navegador')]);
  expect([alone.village.wayBack, alone.village.ifYouGo]).toEqual(['', expect.stringContaining('otro día sigues')]);
  alone.village.hear({ code: '', kept: false });
  expect([alone.village.wayBack, alone.village.ifYouGo]).toEqual(['', expect.stringContaining('puedes perderla')]);
  vi.advanceTimersByTime(60_000);
  expect(alone.said).toEqual([expect.stringContaining('otra pestaña')]);
});

it('lo mismo otra vez, como al volver de un corte de red, no se dice de nuevo', () => {
  const { village, said } = playing();
  for (const kept of [true, false])
    for (let i = 0; i < 3; i++) {
      village.hear({ code: CODE, kept });
      vi.advanceTimersByTime(60_000);
    }
  expect(said).toHaveLength(2);
});

it('el código se dice cuando por fin tiene sitio', () => {
  const { village, said } = playing();
  village.hear({ code: '', kept: false });
  vi.advanceTimersByTime(60_000);
  village.hear({ code: CODE, kept: true });
  vi.advanceTimersByTime(60_000);
  expect(said).toEqual([expect.stringContaining('no se ha podido'), expect.stringContaining('ABCD')]);
});

it('antes de empezar otro viaje dice qué se pierde y qué se queda', () => {
  const { village, at } = playing();
  at(Leg.Village, 1, { resumes: true }, Phase.Lobby);
  expect(village.otherJourney).toMatch(/la etapa 3, las mejoras.* pueblo se quedan\.$/);
});
