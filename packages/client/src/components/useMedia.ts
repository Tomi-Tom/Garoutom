/** Une requête média, suivie en direct ; « non » sans `matchMedia` (jsdom). */

import { useCallback, useSyncExternalStore } from 'react';

function lire(requete: string): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(requete).matches;
}

export function useMedia(requete: string): boolean {
  const abonner = useCallback(
    (rappel: () => void) => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => undefined;
      const media = window.matchMedia(requete);
      media.addEventListener('change', rappel);
      return () => media.removeEventListener('change', rappel);
    },
    [requete],
  );
  return useSyncExternalStore(abonner, () => lire(requete), () => false);
}
