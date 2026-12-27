/**
 * Le retour sous le doigt. iOS l'ignore, un réglage le coupe : jamais le seul
 * porteur d'une information.
 */

import { reglagesActuels } from './reglages.js';

export function vibrer(motif: number | number[]): void {
  if (!reglagesActuels().vibrations || typeof navigator === 'undefined') return;
  try {
    navigator.vibrate?.(motif);
  } catch {
    /* un appareil qui refuse de vibrer ne casse rien */
  }
}
