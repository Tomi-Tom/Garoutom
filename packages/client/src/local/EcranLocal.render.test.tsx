/**
 * La table à un seul téléphone, à l'écran : ce qui se joue ici, c'est le
 * secret. Aucun rôle, aucun choix de nuit ne reste visible quand l'appareil
 * change de main, qu'on le recharge, qu'on le tourne, ou qu'on ouvre le menu.
 */

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { atelier } from '../lib/atelier.js';
import { voixDuSkin } from '../skins/registre.js';
import { EcranLocal } from './EcranLocal.js';
import { CLE_LOCALE, etatInitial, useLocal } from './magasin.js';
import { clore, continuer, distribuer, siegesAppeles, tableVide, type TableLocale } from './table.js';

const NOMS = ['Léa', 'Tom', 'Maxime', 'Inès', 'Zoé', 'Karim', 'Paul', 'Lou'];
const voix = voixDuSkin('thiercelieux');

function neuve(graine = 3): TableLocale {
  return distribuer({ ...tableVide(), noms: NOMS }, graine);
}
/** Avance jusqu'à l'appel de `role`, personne n'ayant joué avant lui. */
function jusquA(role: string, graine = 3): TableLocale {
  let table = neuve(graine);
  for (let i = 0; i < 80; i += 1) {
    if (table.etape?.k === 'appel') {
      if (table.etape.role === role) return table;
      table = clore(table, null);
    } else table = continuer(table);
  }
  throw new Error(`jamais appelé : ${role}`);
}
function jouer(table: TableLocale): void {
  useLocal.setState({ ouverte: true, table, secret: false, interrompue: false });
  render(<EcranLocal />);
}
const texte = () => screen.getByTestId('local').textContent ?? '';
const lever = () => {
  fireEvent.pointerDown(screen.getByRole('button', { name: /Gardez le doigt|gardez le doigt/ }), { button: 0, pointerId: 1 });
  act(() => void vi.advanceTimersByTime(700));
};
const cacherPage = (etat: 'hidden' | 'visible') => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => etat });
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
};

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  cacherPage('visible');
  vi.useRealTimers();
  useLocal.setState({ ouverte: false, table: null, secret: false, interrompue: true });
});

describe('la carte qu’on se passe', () => {
  it('fermée, elle ne dit aucun rôle ; levée, elle le dit ; relâchée, elle se tait', () => {
    const table = neuve();
    jouer(table);
    const role = voix.descriptionRole(table.partie?.players[0]?.role ?? 'villageois');
    expect(texte()).not.toContain(role);
    lever();
    expect(texte()).toContain(role);
    fireEvent.pointerUp(document.querySelector('[data-etat="ouvert"]') as Element);
    expect(texte()).not.toContain(role);
    expect(useLocal.getState().secret).toBe(false);
  });

  it('ne se passe qu’une fois lue, et la suivante arrive fermée', () => {
    jouer(neuve());
    expect(screen.queryByRole('button', { name: /Passer à/ })).toBeNull();
    lever();
    fireEvent.click(screen.getByRole('button', { name: 'Passer à Tom' }));
    expect(useLocal.getState().secret).toBe(false);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Tom');
    expect(document.querySelector('[data-secret], [data-levee]')).toBeNull();
  });

  it.each([
    ['la rotation', () => window.dispatchEvent(new Event('orientationchange'))],
    ['la page qu’on quitte', () => window.dispatchEvent(new Event('pagehide'))],
  ])('%s la referme', (_, geste) => {
    jouer(neuve());
    lever();
    expect(document.querySelector('[data-secret]')).not.toBeNull();
    act(() => void geste());
    expect(document.querySelector('[data-secret], [data-levee]')).toBeNull();
  });
});

describe('la nuit au milieu de la table', () => {
  it('l’appel d’un vivant et celui d’un absent montrent le même écran', () => {
    const table = jusquA('voyante');
    jouer(table);
    const vivant = screen.getByTestId('local').innerHTML;
    cleanup();
    const etape = table.etape?.k === 'appel' ? { ...table.etape, fantomeMs: 12_000 } : null;
    const partie = table.partie;
    if (partie === null) throw new Error('sans partie');
    jouer({ ...table, etape, partie: { ...partie, players: partie.players.map((j) => (j.role === 'voyante' ? { ...j, alive: false } : j)) } });
    const sansId = (html: string) => html.replace(/_r_\w+_|«\w+»|:r\w+:/g, '');
    expect(sansId(screen.getByTestId('local').innerHTML)).toBe(sansId(vivant));
  });

  it('à l’oreille, un vivant qui joue vite et un absent ne se distinguent pas', () => {
    const sons: string[] = [];
    const t0 = () => Math.round(Date.now() / 100);
    let depart = 0;
    const frapper = vi.spyOn(atelier, 'frapper').mockImplementation((n) => void sons.push(`${String(n)} coups à ${String(t0() - depart)}`));
    const berceuse = vi.spyOn(atelier, 'berceuse').mockImplementation(() => void sons.push(`berceuse à ${String(t0() - depart)}`));
    const table = jusquA('voyante');
    const partie = table.partie;
    if (partie === null || table.etape?.k !== 'appel') throw new Error('sans appel');
    const ecouter = (scene: () => void): string[] => {
      sons.length = 0;
      depart = t0();
      scene();
      act(() => void vi.advanceTimersByTime(12_500));
      cleanup();
      return [...sons];
    };
    const vivant = ecouter(() => {
      jouer(table);
      lever();
      const voyante = siegesAppeles(partie, 'voyante')[0];
      const cible = NOMS[voyante === 0 ? 1 : 0] ?? '';
      fireEvent.click(screen.getByRole('button', { name: cible }));
      fireEvent.click(screen.getByRole('button', { name: `Voir la carte de ${cible}` }));
      fireEvent.click(screen.getByRole('button', { name: 'C’est vu, je referme' }));
    });
    const absent = ecouter(() => jouer({ ...table, etape: { k: 'appel', role: 'voyante', fantomeMs: 12_000 } }));
    // Deux signaux et la berceuse ; l'horloge de l'écran bat par cinquième de seconde.
    const sansHeure = (suite: string[]) => suite.map((son) => son.split(' à ')[0]);
    const heures = (suite: string[]) => suite.map((son) => Number(son.split(' à ')[1]));
    expect(sansHeure(vivant)).toEqual(['3 coups', '3 coups', 'berceuse']);
    expect(sansHeure(absent)).toEqual(sansHeure(vivant));
    heures(vivant).forEach((heure, i) => expect(Math.abs(heure - (heures(absent)[i] ?? 0))).toBeLessThanOrEqual(3));
    frapper.mockRestore();
    berceuse.mockRestore();
  });

  it('la page passée derrière met la nuit en pause, le choix refermé', () => {
    jouer(jusquA('loup'));
    lever();
    expect(texte()).toContain('Qui dévorez-vous');
    cacherPage('hidden');
    cacherPage('visible');
    expect(texte()).not.toContain('dévorez');
    expect(texte()).toContain('en pause');
    fireEvent.click(screen.getByRole('button', { name: 'Reprendre' }));
    expect(texte()).not.toContain('dévorez');
  });

  it('le menu referme le choix, et le choix reste fermé quand le menu se referme', () => {
    jouer(jusquA('sorciere'));
    lever();
    expect(document.querySelector('[data-secret]')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    expect(document.querySelector('[data-secret]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Revoir sa carte' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Refermer' }));
    expect(document.querySelector('[data-secret]')).toBeNull();
  });

  it('la carte sondée se referme dès qu’on la quitte, et ne revient pas au rechargement', () => {
    const table = jusquA('voyante');
    const partie = table.partie;
    if (partie === null) throw new Error('sans partie');
    const voyante = siegesAppeles(partie, 'voyante')[0];
    const cible = partie.players.find((j) => j.seat !== voyante)?.seat ?? 0;
    jouer(table);
    lever();
    fireEvent.click(screen.getByRole('button', { name: NOMS[cible] ?? '' }));
    fireEvent.click(screen.getByRole('button', { name: `Voir la carte de ${NOMS[cible] ?? ''}` }));
    expect(document.querySelector('[data-secret]')).not.toBeNull();
    cleanup();
    act(() => useLocal.setState(etatInitial()));
    render(<EcranLocal />);
    expect(document.querySelector('[data-secret]')).toBeNull();
    expect(texte()).toContain('en pause');
  });

  it('un choix sans réponse se clôt seul', () => {
    jouer(jusquA('loup'));
    act(() => void vi.advanceTimersByTime(61_000));
    expect(useLocal.getState().table?.etape?.k).not.toBe('appel');
  });
});

describe('le rangement', () => {
  it('ne range jamais qu’un secret est ouvert', () => {
    jouer(neuve());
    lever();
    act(() => {
      const { table, poser } = useLocal.getState();
      if (table !== null) poser(table, true);
    });
    expect(localStorage.getItem(CLE_LOCALE)).not.toContain('"secret"');
    expect(etatInitial()).toMatchObject({ secret: false, interrompue: true });
  });
});

describe('la préparation', () => {
  it('dit ce qui manque, puis distribue', () => {
    useLocal.setState({ ouverte: true, table: null, secret: false, interrompue: true });
    render(<EcranLocal />);
    fireEvent.click(screen.getByRole('button', { name: 'Distribuer les cartes' }));
    expect(screen.getByRole('alert').textContent).toContain('Il manque 6 prénoms');
    screen.getAllByRole('textbox').forEach((champ, i) => {
      fireEvent.change(champ, { target: { value: NOMS[i] } });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Distribuer 6 cartes' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Léa');
    expect(useLocal.getState().table?.noms).toEqual(NOMS.slice(0, 6));
  });
});
