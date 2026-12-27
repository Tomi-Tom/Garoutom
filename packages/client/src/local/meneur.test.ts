import { describe, expect, it } from 'vitest';

import type { GameEvent } from '@garoutom/engine';

import { aUneVoix, phraseDAnnonce, phraseDAppel, phraseDeFin, PHRASES } from './meneur.js';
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
    expect(aUneVoix('nulle-part')).toBe(false);
  });
});
