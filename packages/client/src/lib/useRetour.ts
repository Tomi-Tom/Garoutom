/**
 * Le bouton « retour » du téléphone referme ce qui est ouvert — une feuille,
 * le fil — au lieu de quitter le jeu.
 *
 * À l'ouverture, on pousse une entrée d'historique ; « retour » la consomme et
 * ferme. Fermé autrement (bouton, voile, glissé), l'entrée est rendue. Les
 * feuilles peuvent s'empiler : seule la dernière ouverte répond.
 */

import { useEffect, useRef } from 'react';

import { estTelephone } from '../components/useEstTelephone.js';

const pile: { fermer: () => void }[] = [];
/** Les retours qu'on a demandés soi-même : ils ne ferment rien. */
let rendus = 0;
let branche = false;

function surRetour(): void {
  if (rendus > 0) {
    rendus -= 1;
    return;
  }
  pile.pop()?.fermer();
}

export function useRetour(ouvert: boolean, fermer: () => void): void {
  const rappel = useRef(fermer);
  rappel.current = fermer;
  useEffect(() => {
    if (!ouvert || !estTelephone()) return;
    if (!branche) {
      branche = true;
      window.addEventListener('popstate', surRetour);
    }
    const entree = { fermer: () => rappel.current() };
    // Différé d'un pas : le double montage de développement ne pousse rien.
    let pousse = false;
    const minuteur = setTimeout(() => {
      pousse = true;
      pile.push(entree);
      window.history.pushState({ ...(window.history.state as object | null), feuille: pile.length }, '');
    }, 0);
    return () => {
      clearTimeout(minuteur);
      const rang = pile.indexOf(entree);
      if (!pousse || rang === -1) return;
      pile.splice(rang, 1);
      rendus += 1;
      window.history.back();
    };
  }, [ouvert]);
}
