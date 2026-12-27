/**
 * La nuit, à l'oreille : un rôle vivant qui joue vite et un rôle mort donnent
 * la même suite de sons aux mêmes instants, quelle que soit la voix choisie —
 * et chaque voix, même lente, a le temps de finir ses phrases.
 */

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { atelier } from '../lib/atelier.js';
import { EcranLocal } from './EcranLocal.js';
import { useLocal } from './magasin.js';
import { APPEL_MIN_MS, clore, continuer, distribuer, siegesAppeles, tableVide, type RoleAppele, type TableLocale } from './table.js';

const oreille = vi.hoisted(() => ({
  sons: [] as { nom: string; a: number; duree: number }[],
  durees: { ouvre: 0, referme: 0 },
}));

vi.mock('./meneur.js', async (importer) => {
  const vrai = await importer<typeof import('./meneur.js')>();
  const duree = (id: string) => (id.endsWith('-ouvre') ? oreille.durees.ouvre : id.endsWith('-referme') ? oreille.durees.referme : 0);
  return {
    ...vrai,
    dureePhrase: (_: string, id: string) => duree(id),
    dire: (_: string, id: string) => void oreille.sons.push({ nom: id, a: Date.now(), duree: duree(id) }),
  };
});

/** Trois voix qui ne parlent pas à la même vitesse, et « Sans voix ». */
const VITESSES = [
  ['une voix vive', { ouvre: 2_400, referme: 1_300 }],
  ['une voix posée', { ouvre: 4_700, referme: 2_900 }],
  ['une voix très lente', { ouvre: 7_600, referme: 5_200 }],
  ['sans voix', { ouvre: 0, referme: 0 }],
] as const;
const NOMS = ['Léa', 'Tom', 'Maxime', 'Inès', 'Zoé', 'Karim', 'Paul', 'Lou'];

function jusquA(role: RoleAppele): TableLocale {
  let table = distribuer({ ...tableVide(), noms: NOMS }, 3);
  for (let i = 0; i < 80; i += 1) {
    if (table.etape?.k === 'appel') {
      if (table.etape.role === role) return table;
      table = clore(table, null);
    } else table = continuer(table);
  }
  throw new Error(`jamais appelé : ${role}`);
}

/** Avance par petits pas : l'écran suit l'horloge, comme en vrai. */
function attendre(ms: number): void {
  for (let passe = 0; passe < ms; passe += 100) act(() => void vi.advanceTimersByTime(100));
}
const toucher = (nom: string) => fireEvent.click(screen.getByRole('button', { name: nom }));

function repondre(table: TableLocale, role: RoleAppele): void {
  fireEvent.pointerDown(screen.getByRole('button', { name: /gardez le doigt/ }), { button: 0, pointerId: 1 });
  attendre(700);
  if (role === 'loup') toucher('Personne');
  else if (role === 'sorciere') toucher('Ne rien faire');
  else {
    const siege = table.partie === null ? 0 : siegesAppeles(table.partie, role)[0];
    const cible = NOMS[siege === 0 ? 1 : 0] ?? '';
    toucher(cible);
    toucher(`Voir la carte de ${cible}`);
    toucher('C’est vu, je referme');
  }
}

/** Ce que la table entend, du signal jusqu'à l'écran suivant ; les heures partent du signal. */
function ecouter(table: TableLocale, role: RoleAppele, vivant: boolean, deuxFois = false) {
  oreille.sons.length = 0;
  const depart = Date.now();
  useLocal.setState({ ouverte: true, table, secret: false, interrompue: false });
  render(<EcranLocal />, { wrapper: deuxFois ? StrictMode : undefined });
  if (vivant) repondre(table, role);
  for (let i = 0; i < 400; i += 1) {
    const etape = useLocal.getState().table?.etape;
    if (etape?.k !== 'vision' && etape?.k !== 'rendormir' && !(etape?.k === 'appel' && etape.role === role)) break;
    attendre(100);
  }
  const fin = Date.now() - depart;
  cleanup();
  return { suite: oreille.sons.map((son) => ({ ...son, a: son.a - depart })).filter((son) => son.a < fin), fin };
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  const noter = (nom: string, duree: number) => () => void oreille.sons.push({ nom, a: Date.now(), duree });
  vi.spyOn(atelier, 'frapper').mockImplementation(noter('signal', 2_200));
  vi.spyOn(atelier, 'hurlement').mockImplementation(noter('signal', 1_600));
  vi.spyOn(atelier, 'berceuse').mockImplementation(noter('berceuse', 800));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
  useLocal.setState({ ouverte: false, table: null, secret: false, interrompue: true });
});

describe.each(VITESSES)('avec %s', (_, durees) => {
  it.each(['voyante', 'loup', 'sorciere'] as const)('l’appel « %s » sonne pareil pour un vivant et pour un mort', (role) => {
    oreille.durees = { ...durees };
    const table = jusquA(role);
    const vivant = ecouter(table, role, true);
    const mort = ecouter({ ...table, etape: { k: 'appel', role, fantomeMs: APPEL_MIN_MS } }, role, false);

    expect(vivant.suite.map((son) => son.nom)).toEqual(['signal', `${role}-ouvre`, 'signal', 'berceuse', `${role}-referme`]);
    expect(mort.suite.map((son) => son.nom)).toEqual(vivant.suite.map((son) => son.nom));
    // L'horloge des écrans bat tous les 200 ms : rien qu'une oreille distingue.
    vivant.suite.forEach((son, i) => expect(Math.abs(son.a - (mort.suite[i]?.a ?? 0))).toBeLessThanOrEqual(400));
    expect(Math.abs(vivant.fin - mort.fin)).toBeLessThanOrEqual(600);

    // Aucune phrase n'est coupée par le son suivant, ni par l'écran suivant.
    for (const { suite, fin } of [vivant, mort]) {
      suite.forEach((son, i) => expect(son.a + son.duree).toBeLessThanOrEqual(suite[i + 1]?.a ?? fin));
    }
  });
});

it('un écran préparé deux fois par le navigateur ne sonne pas deux fois', () => {
  oreille.durees = { ouvre: 2_400, referme: 1_300 };
  const { suite } = ecouter(jusquA('voyante'), 'voyante', true, true);
  expect(suite.map((son) => son.nom)).toEqual(['signal', 'voyante-ouvre', 'signal', 'berceuse', 'voyante-referme']);
});
