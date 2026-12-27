import { afterEach, describe, expect, it, vi } from 'vitest';

import type { GameEvent } from '@garoutom/engine';

import {
  CLE_MENEUR,
  cleDe,
  dureePhrase,
  estEnregistree,
  lireChoix,
  phraseDAnnonce,
  phraseDAppel,
  phraseDeFin,
  PHRASES,
  prechargerMeneur,
  useMeneur,
  VOIX,
} from './meneur.js';
import { APPELS } from './table.js';

describe('le choix des phrases', () => {
  it('a deux phrases par rôle appelé, et ne demande rien d’autre que le rôle', () => {
    for (const role of APPELS) {
      expect(PHRASES).toContain(phraseDAppel(role, 'ouvre'));
      expect(PHRASES).toContain(phraseDAppel(role, 'referme'));
    }
    expect(phraseDAppel).toHaveLength(2);
  });

  it('dit les nouvelles sans jamais nommer personne', () => {
    const mort = { seat: 2, cause: 'loups', role: 'voyante' } as const;
    const cas: [GameEvent[], string | null][] = [
      [[{ type: 'aube-paisible' }], 'aube-paisible'],
      [[{ type: 'morts', deaths: [mort] }], 'aube-mort'],
      [[{ type: 'morts', deaths: [mort, { ...mort, seat: 3 }] }], 'aube-morts'],
      [[{ type: 'vote', tally: {}, executed: null }], 'vote-personne'],
      [[{ type: 'vote', tally: { 2: 4 }, executed: 2 }, { type: 'morts', deaths: [mort] }], 'vote-condamne'],
      [[{ type: 'vote', tally: { 2: 4 }, executed: 2 }, { type: 'grace', seat: 2 }], 'grace'],
      [[{ type: 'tir', hunter: 1, target: 2 }, { type: 'morts', deaths: [mort] }], 'tir-atteint'],
      [[{ type: 'tir', hunter: 1, target: null }], 'tir-en-lair'],
      [[{ type: 'capitaine', seat: 1, from: null }], 'capitaine-elu'],
      [[{ type: 'capitaine', seat: 1, from: 4 }], 'capitaine-successeur'],
      [[], null],
    ];
    for (const [evenements, attendue] of cas) expect(phraseDAnnonce(evenements)).toBe(attendue);
  });

  it('a une phrase pour chaque fin possible à cette table', () => {
    for (const vainqueur of ['village', 'loups', 'amoureux', 'personne'] as const) {
      expect(PHRASES).toContain(phraseDeFin(vainqueur));
    }
    expect(phraseDeFin('loupBlanc')).toBeNull();
  });

  it('un univers inconnu n’a pas de voix, et n’en casse rien', () => {
    for (const voix of VOIX) expect(estEnregistree(voix.id, 'nulle-part')).toBe(false);
    expect(dureePhrase('nulle-part', 'nuit-tombe')).toBe(0);
  });
});

describe('la voix choisie', () => {
  afterEach(() => {
    localStorage.removeItem(CLE_MENEUR);
    useMeneur.setState({ voix: '1-vieux-conteur' });
    vi.restoreAllMocks();
  });

  it('est d’office le vieux conteur, puis celle qu’on a gardée sur le téléphone', () => {
    localStorage.removeItem(CLE_MENEUR);
    expect(lireChoix()).toBe('1-vieux-conteur');
    useMeneur.getState().choisir('2-conteuse');
    expect(lireChoix()).toBe('2-conteuse');
    useMeneur.getState().choisir('aucune');
    expect(lireChoix()).toBe('aucune');
    localStorage.setItem(CLE_MENEUR, 'une-voix-disparue');
    expect(lireChoix()).toBe('1-vieux-conteur');
  });

  it('se range par voix, puis par univers', () => {
    expect(cleDe('2-conteuse', 'pirates', 'nuit-tombe')).toBe('./meneur/2-conteuse/pirates/nuit-tombe.mp3');
  });

  it('« Sans voix » ne charge rien', () => {
    const chercher = vi.spyOn(globalThis, 'fetch');
    prechargerMeneur('aucune', 'thiercelieux');
    expect(chercher).not.toHaveBeenCalled();
  });
});
