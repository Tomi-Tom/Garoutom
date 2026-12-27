/**
 * La table à un seul téléphone, rangée sur l'appareil.
 *
 * Un magasin à part de celui du réseau (`lib/store.ts`) : le serveur n'y entre
 * pas, et la partie en ligne n'en sait rien. Il voyage dans le paquet initial —
 * la racine doit savoir s'il faut rouvrir la table — ; les règles, elles, sont
 * dans le morceau de l'écran (`table.ts`).
 *
 * `secret` est la seule porte par laquelle un rôle ou un choix de nuit peut
 * paraître. Elle ne s'ouvre que d'un geste, n'est **jamais rangée**, et se
 * referme d'elle-même : au changement d'écran, au menu, à la rotation, quand la
 * page passe derrière, au rechargement.
 */

import { create } from 'zustand';

import type { Heure } from '../components/caprices/useTirage.js';
import { codeDeLUrl } from '../lib/actions.js';
import type { TableLocale } from './table.js';

export const CLE_LOCALE = 'garoutom.local';

interface Rangement {
  ouverte: boolean;
  table: TableLocale;
}

interface MagasinLocal {
  /** L'écran « un seul téléphone » est à l'affiche. */
  ouverte: boolean;
  table: TableLocale | null;
  /** Un secret est montré, sous un geste. */
  secret: boolean;
  /** La nuit s'est interrompue (page passée derrière, rechargement) : un geste la relance. */
  interrompue: boolean;
  ouvrir: () => void;
  fermer: () => void;
  /** Range un nouvel état de la table ; le secret se referme, sauf `garderSecret`. */
  poser: (table: TableLocale, garderSecret?: boolean) => void;
  montrer: () => void;
  cacher: () => void;
  interrompre: () => void;
  relancer: () => void;
}

function lire(): Rangement | null {
  try {
    const brut: unknown = JSON.parse(localStorage.getItem(CLE_LOCALE) ?? 'null');
    if (typeof brut !== 'object' || brut === null) return null;
    const { ouverte, table } = brut as Partial<Rangement>;
    // Une autre version, un rangement abîmé : on repart d'une table neuve.
    if (typeof table !== 'object' || table === null || table.v !== 1 || !Array.isArray(table.noms)) return null;
    return { ouverte: ouverte === true, table };
  } catch {
    return null;
  }
}

function ecrire(rangement: Rangement): void {
  try {
    localStorage.setItem(CLE_LOCALE, JSON.stringify(rangement));
  } catch {
    // Sans stockage, la partie se joue quand même — sans survivre au rechargement.
  }
}

/** L'état au chargement : une invitation (`?table=`) passe avant la table du téléphone. */
export function etatInitial(): Pick<MagasinLocal, 'ouverte' | 'table' | 'secret' | 'interrompue'> {
  const range = lire();
  return {
    ouverte: range?.ouverte === true && codeDeLUrl() === null,
    table: range?.table ?? null,
    secret: false,
    interrompue: true,
  };
}

export const useLocal = create<MagasinLocal>((set, get) => ({
  ...etatInitial(),
  ouvrir: () => {
    set({ ouverte: true, secret: false });
    const { table } = get();
    if (table !== null) ecrire({ ouverte: true, table });
  },
  fermer: () => {
    set({ ouverte: false, secret: false, interrompue: true });
    const { table } = get();
    if (table !== null) ecrire({ ouverte: false, table });
  },
  poser: (table, garderSecret = false) => {
    set((etat) => ({ table, secret: garderSecret && etat.secret }));
    ecrire({ ouverte: get().ouverte, table });
  },
  montrer: () => set({ secret: true }),
  cacher: () => set({ secret: false }),
  interrompre: () => set({ secret: false, interrompue: true }),
  relancer: () => set({ interrompue: false }),
}));

/** L'heure de la table locale : la nuit dès qu'un secret circule. */
export function heureLocale(table: TableLocale | null): Heure {
  switch (table?.etape?.k) {
    case 'cartes':
    case 'endormir':
    case 'appel':
    case 'vision':
    case 'rendormir':
    case 'lies':
      return 'nuit';
    default:
      return 'jour';
  }
}
