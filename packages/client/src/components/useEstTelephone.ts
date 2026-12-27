/**
 * Un téléphone tenu en main : un doigt, et un écran étroit — ou bas, quand on
 * le couche. Une fenêtre de bureau rétrécie n'en est pas un, une tablette non
 * plus : leur affichage ne change pas.
 *
 * `telephone.css` porte la même requête ; ce crochet sert quand la
 * **structure** change (la carte descend sous le pouce, l'accueil tient en un
 * écran). Sans `matchMedia` (jsdom), la réponse est « non ».
 */

import { useMedia } from './useMedia.js';

export const REQUETE_TELEPHONE =
  '(pointer: coarse) and (max-width: 760px), (pointer: coarse) and (max-height: 500px)';

/** Le téléphone couché : la place à gauche, l'action à droite. */
export const REQUETE_COUCHE = '(pointer: coarse) and (max-height: 500px) and (orientation: landscape)';

export function useEstTelephone(): boolean {
  return useMedia(REQUETE_TELEPHONE);
}

/** La même question, hors de React (un geste qui commence). */
export function estTelephone(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(REQUETE_TELEPHONE).matches;
}
