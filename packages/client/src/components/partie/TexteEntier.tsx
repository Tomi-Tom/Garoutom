/**
 * Un texte qui se lit toujours en entier.
 *
 * Les zones du gabarit gardent leur hauteur (loi N1) : une consigne trop
 * longue pour la sienne ne se coupe pas d'un « … », elle s'écrit un cran plus
 * petit, jusqu'à 14 px — la zone du téléphone est taillée pour que la plus
 * longue y tienne à ce corps-là. Hors du gabarit mobile, les zones grandissent
 * avec leur texte et le premier corps suffit.
 */
import { useLayoutEffect, useRef, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';

const CORPS = [20, 19, 18, 17, 16, 15, 14] as const;

export function TexteEntier({
  children,
  corps = 18,
  onDeborde,
  className = '',
  style,
  ...reste
}: Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
  children: ReactNode;
  /** Le corps voulu, si la place le permet. */
  corps?: number;
  /** Même à 14 px, la zone déborde : à l'appelant de dire plus court. */
  onDeborde?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const zone = el?.closest<HTMLElement>('[data-boite-texte], .gabarit-zone') ?? null;
    if (el === null || zone === null) return;
    let monte = true;
    const ajuster = () => {
      if (!monte) return;
      const { paddingTop, paddingBottom } = getComputedStyle(zone);
      const dispo = zone.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom);
      for (const taille of CORPS) {
        if (taille > corps) continue;
        el.style.setProperty('--corps', `${String(taille)}px`);
        if (dispo <= 0 || el.scrollHeight <= dispo + 1) return;
      }
      onDeborde?.();
    };
    ajuster();
    void document.fonts?.ready.then(ajuster);
    if (typeof ResizeObserver === 'undefined') return;
    const observateur = new ResizeObserver(ajuster);
    observateur.observe(zone);
    return () => {
      monte = false;
      observateur.disconnect();
    };
  });

  return (
    <div
      ref={ref}
      {...reste}
      className={`texte-entier w-full ${className}`}
      style={{ '--corps': `${String(corps)}px`, ...style } as CSSProperties}
    >
      {children}
    </div>
  );
}

/**
 * Ce qui se passe pour qui n'a rien à faire : l'état, dit en toutes lettres
 * (« Vous dormez. La meute choisit sa proie. »), puis la légende du graveur.
 */
export function EtatDuMoment({ etat, legende }: { etat: string; legende: string }) {
  return (
    <>
      <span data-testid="etat-du-moment" className="block font-semibold">
        {etat}
      </span>
      <span data-legende="" className="legende-du-moment block">
        {legende}
      </span>
    </>
  );
}
