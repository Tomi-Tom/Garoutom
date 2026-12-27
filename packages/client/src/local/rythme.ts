/**
 * Le rythme de la nuit, à l'oreille.
 *
 * Les voix du meneur ne parlent pas à la même vitesse : la nuit s'étire pour
 * laisser finir chaque phrase. Ces temps ne dépendent que de la phrase dite —
 * donc de la voix, de l'univers et du rôle appelé, que toute la table connaît.
 * Rien ici ne sait si le rôle vit encore, ni si quelqu'un a répondu.
 */

import { APPEL_MIN_MS } from './table.js';

/** Le signal d'abord, la phrase ensuite. */
export const PHRASE_MS = 2_600;
/** Après la berceuse, le meneur dit de refermer les yeux. */
export const REFERME_MS = 900;
/** Après la berceuse du soir, il dit que la nuit tombe. */
export const TOMBEE_MS = 1_200;
/** Un souffle entre deux sons. */
const SOUFFLE_MS = 600;
/** Le signal redonné a le temps de finir. */
const SIGNAL_MS = 4_000;

export interface RythmeDAppel {
  /** Quand le signal est redonné. */
  rappelMs: number;
  /** L'appel ne se referme jamais avant, à l'oreille. */
  minMs: number;
}

export function rythmeDAppel(phraseMs: number): RythmeDAppel {
  const rappelMs = Math.max(APPEL_MIN_MS - SIGNAL_MS, PHRASE_MS + phraseMs + SOUFFLE_MS);
  return { rappelMs, minMs: rappelMs + SIGNAL_MS };
}

/** Le temps qu'un rôle referme les yeux avant l'appel suivant. */
export function tempsDeRefermer(phraseMs: number): number {
  return Math.max(5_000, REFERME_MS + phraseMs + SOUFFLE_MS);
}

/** Le temps de reposer le téléphone et de fermer les yeux. */
export function tempsDeSeCoucher(phraseMs: number): number {
  return Math.max(6_000, TOMBEE_MS + phraseMs + SOUFFLE_MS);
}
