/**
 * Le clavier tactile, et la hauteur qui reste au-dessus de lui.
 *
 * Android et iOS ne réduisent pas toujours la page quand le clavier s'ouvre :
 * la saisie du fil finissait dessous. On suit donc la fenêtre **visible**
 * (`visualViewport`) : sa hauteur dimensionne l'écran (`--hauteur-vue`), et
 * `data-clavier`, posé sur <html> tant qu'un champ est en cours de saisie dans
 * une fenêtre amputée, laisse la feuille de style replier ce qui ne sert pas
 * à écrire. Téléphone seulement.
 */

import { useEffect } from 'react';

import { estTelephone } from '../components/useEstTelephone.js';

/** Sous cette part de la hauteur pleine, ce qui manque est un clavier. */
const PART_AMPUTEE = 0.78;

/** La hauteur de l'écran dans le sens où on le tient (iOS ne l'échange pas en tournant). */
function hauteurEcran(largeurVue: number): number {
  const { width, height } = window.screen;
  const [petit, grand] = width < height ? [width, height] : [height, width];
  return largeurVue > petit * 1.05 ? petit : grand;
}

export function useClavier(): void {
  useEffect(() => {
    const vue = typeof window === 'undefined' ? null : (window.visualViewport ?? null);
    if (vue === null) return;
    const racine = document.documentElement;
    let pleine = vue.height;
    let largeur = vue.width;

    const suivre = () => {
      if (!estTelephone()) {
        racine.style.removeProperty('--hauteur-vue');
        racine.removeAttribute('data-clavier');
        return;
      }
      // Un pincement réduit aussi la fenêtre visible : ce n'est pas un clavier.
      if (vue.scale > 1.05) return;
      const champ = document.activeElement;
      const saisie = champ instanceof HTMLInputElement || champ instanceof HTMLTextAreaElement;
      if (Math.abs(vue.width - largeur) > 1) {
        // Le téléphone a tourné. Clavier ouvert, la hauteur vue ne dit plus la
        // pleine : l'écran, moins les barres du navigateur, la remplace.
        largeur = vue.width;
        pleine = saisie ? Math.max(vue.height, hauteurEcran(vue.width) * 0.85) : vue.height;
      }
      if (!saisie) pleine = Math.max(pleine, vue.height);
      const clavier = saisie && vue.height < pleine * PART_AMPUTEE;
      racine.style.setProperty('--hauteur-vue', `${String(Math.round(vue.height))}px`);
      racine.toggleAttribute('data-clavier', clavier);
      // iOS fait glisser la page sous le clavier : on la remet en place.
      if (clavier && (window.scrollY !== 0 || vue.offsetTop > 0)) window.scrollTo(0, 0);
    };

    suivre();
    vue.addEventListener('resize', suivre);
    vue.addEventListener('scroll', suivre);
    document.addEventListener('focusin', suivre);
    document.addEventListener('focusout', suivre);
    return () => {
      vue.removeEventListener('resize', suivre);
      vue.removeEventListener('scroll', suivre);
      document.removeEventListener('focusin', suivre);
      document.removeEventListener('focusout', suivre);
      racine.style.removeProperty('--hauteur-vue');
      racine.removeAttribute('data-clavier');
    };
  }, []);
}
