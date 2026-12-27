/**
 * L'appui long (SPEC § 5.2, § 5.4) : le geste qui montre un secret — sa
 * carte, son carnet — sans jamais le laisser à l'écran.
 *
 * - Pouce posé : l'anneau se remplit en 12 crans (600 ms), puis `onDebut()`
 *   — le secret paraît.
 * - Il reste visible **tant que le pouce est posé**, et se recache
 *   (`onFin()`) au relâchement, au changement d'onglet (`visibilitychange`),
 *   à la perte du focus, et au plus tard après `dureeMs` (8 s, P0-2).
 * - Relâché pendant l'armement : rien n'a paru, rien ne se recache.
 * - **Au téléphone, le pouce peut aussi lever la carte** : il glisse vers le
 *   haut, le secret paraît dès qu'elle est assez haute — sans attendre
 *   l'armement — ; il redescend, ou se lève, et la carte retombe. La hauteur
 *   se lit dans `--leve` (0 à 1), posée sur <html> : le dos de la carte suit
 *   le doigt sans passer par React.
 * - Clavier : **Espace tenu** fait le même geste ; Entrée ouvre une lecture
 *   de `dureeMs` au plus (Entrée ou Échap la referment).
 *
 * La nuit, il prend l'habit des autres boutons de la barre (palier III) :
 * rien ne distingue un bouton qui agit d'un bouton qui montre la carte (N2,
 * N5). La durée est la même horloge pour tous (N6).
 */

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

import { APPUI_ARMEMENT_MS, APPUI_CRANS, LECTURE_MAX_MS } from '../../anim/tokens.js';
import { vibrer } from '../../lib/vibrer.js';
import { estTelephone } from '../useEstTelephone.js';

/** La carte est levée : de combien le pouce est monté, en pixels. */
export const LEVER_PX = 56;
/** Levée au glissé, elle retombe dès que le pouce est redescendu sous cette hauteur. */
export const RETOMBE_PX = 20;

/** La hauteur de la carte sous le pouce, de 0 (posée) à 1 (levée) ; `null` : pas de geste. */
function poserLever(part: number | null): void {
  const style = document.documentElement.style;
  if (part === null) style.removeProperty('--leve');
  else style.setProperty('--leve', part.toFixed(3));
}

type Etat = 'repos' | 'armement' | 'ouvert';

/** Les 12 crans de l'anneau, gravés en travers de la piste. */
const CRANS = Array.from({ length: APPUI_CRANS }, (_, i) => {
  const a = (i / APPUI_CRANS) * 2 * Math.PI;
  const p = (r: number) => `${(13 + r * Math.sin(a)).toFixed(2)} ${(13 - r * Math.cos(a)).toFixed(2)}`;
  return `M${p(8.2)}L${p(11.8)}`;
}).join('');

export function AppuiLong({
  libelle,
  dureeMs = LECTURE_MAX_MS,
  onDebut,
  onFin,
  className,
  disabled,
  libelleCourt,
  doublure = false,
  muet = false,
}: {
  libelle: string;
  dureeMs?: number;
  onDebut: () => void;
  onFin: () => void;
  className?: string;
  disabled?: boolean;
  /**
   * Le libellé quand le bouton est étroit (moins de 210 px : à côté d'un
   * autre bouton dans la barre au pouce) — « Ma carte » plutôt que « Gardez
   * le pouce : ma carte » sur trois lignes. Le nom accessible reste
   * `libelle`.
   */
  libelleCourt?: string;
  /** Sans vibration : un téléphone posé sur la table, la nuit, s'entendrait. */
  muet?: boolean;
  /**
   * Le même geste, posé une seconde fois à l'écran (la carte elle-même, au
   * téléphone) : muet pour les lecteurs d'écran et le clavier, qui ont déjà
   * le bouton de la barre.
   */
  doublure?: boolean;
}) {
  const [etat, setEtat] = useState<Etat>('repos');
  // L'état vit aussi dans une référence : les écouteurs (minuteurs,
  // `visibilitychange`) le lisent sans attendre un nouveau rendu.
  const etatRef = useRef<Etat>('repos');
  const armement = useRef<ReturnType<typeof setTimeout> | null>(null);
  const echeance = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Le pouce qui tient, et d'où il est parti ; `levee` : ouvert au glissé. */
  const pouce = useRef<{ id: number; y: number; levee: boolean } | null>(null);
  const rappels = useRef({ onDebut, onFin });
  rappels.current = { onDebut, onFin };

  const changer = (suivant: Etat) => {
    etatRef.current = suivant;
    setEtat(suivant);
  };

  const effacerMinuteurs = () => {
    if (armement.current !== null) clearTimeout(armement.current);
    if (echeance.current !== null) clearTimeout(echeance.current);
    armement.current = null;
    echeance.current = null;
  };

  /** Recache, d'une image (`--m-reencrer` : 0 ms). */
  const fermer = useCallback(() => {
    effacerMinuteurs();
    if (pouce.current !== null) poserLever(null);
    pouce.current = null;
    const etaitOuvert = etatRef.current === 'ouvert';
    if (etatRef.current !== 'repos') changer('repos');
    if (etaitOuvert) rappels.current.onFin();
  }, []);

  const ouvrir = useCallback(() => {
    effacerMinuteurs();
    changer('ouvert');
    rappels.current.onDebut();
    echeance.current = setTimeout(fermer, dureeMs);
  }, [dureeMs, fermer]);

  const armer = () => {
    if (disabled === true || etatRef.current !== 'repos') return;
    changer('armement');
    armement.current = setTimeout(ouvrir, APPUI_ARMEMENT_MS);
  };

  // L'onglet qui passe derrière, la page qu'on quitte : le secret se recache.
  useEffect(() => {
    const surVisibilite = () => {
      if (document.visibilityState === 'hidden') fermer();
    };
    document.addEventListener('visibilitychange', surVisibilite);
    window.addEventListener('pagehide', fermer);
    // Un téléphone qu'on tourne se montre à quelqu'un d'autre : on recache.
    window.addEventListener('orientationchange', fermer);
    return () => {
      document.removeEventListener('visibilitychange', surVisibilite);
      window.removeEventListener('pagehide', fermer);
      window.removeEventListener('orientationchange', fermer);
    };
  }, [fermer]);

  // Démonté pouce posé : on recache quand même.
  useEffect(() => fermer, [fermer]);

  // Éteint en plein geste : on recache.
  useEffect(() => {
    if (disabled === true) fermer();
  }, [disabled, fermer]);

  const surPointeurBas = (evenement: PointerEvent<HTMLButtonElement>) => {
    // Le bouton principal seulement (un clic droit ne montre rien).
    if (evenement.button > 0) return;
    // Le pouce peut glisser hors du bouton sans le relâcher.
    if (evenement.currentTarget.setPointerCapture !== undefined) {
      try {
        evenement.currentTarget.setPointerCapture(evenement.pointerId);
      } catch {
        // Un pointeur synthétique (tests) n'a rien à capturer.
      }
    }
    if (disabled !== true && etatRef.current === 'repos' && evenement.pointerType === 'touch' && estTelephone()) {
      pouce.current = { id: evenement.pointerId, y: evenement.clientY, levee: false };
      if (!muet) vibrer(8);
    }
    armer();
  };

  const surPointeurBouge = (evenement: PointerEvent<HTMLButtonElement>) => {
    const tenu = pouce.current;
    if (tenu === null || tenu.id !== evenement.pointerId) return;
    const monte = tenu.y - evenement.clientY;
    poserLever(Math.max(0, Math.min(1, monte / LEVER_PX)));
    if (etatRef.current === 'armement' && monte >= LEVER_PX) {
      tenu.levee = true;
      if (!muet) vibrer(14);
      ouvrir();
    } else if (etatRef.current === 'ouvert' && tenu.levee && monte < RETOMBE_PX) {
      fermer();
    }
  };

  const surTouche = (evenement: KeyboardEvent<HTMLButtonElement>) => {
    if (evenement.key === ' ') {
      evenement.preventDefault();
      if (!evenement.repeat) armer();
    } else if (evenement.key === 'Enter') {
      evenement.preventDefault();
      if (evenement.repeat) return;
      if (etatRef.current === 'repos' && disabled !== true) ouvrir();
      else fermer();
    } else if (evenement.key === 'Escape') {
      fermer();
    }
  };

  const classes = ['bouton', 'bouton-secondaire', 'appui-long'];
  if (className !== undefined) classes.push(className);

  return (
    <button
      type="button"
      className={classes.join(' ')}
      data-etat={etat}
      data-libelle-court={libelleCourt === undefined ? undefined : ''}
      aria-label={libelleCourt === undefined ? undefined : libelle}
      aria-pressed={etat === 'ouvert'}
      aria-hidden={doublure ? true : undefined}
      tabIndex={doublure ? -1 : undefined}
      aria-keyshortcuts="Space Enter"
      disabled={disabled}
      onPointerDown={surPointeurBas}
      onPointerMove={surPointeurBouge}
      onPointerUp={fermer}
      onPointerCancel={fermer}
      onLostPointerCapture={fermer}
      onKeyDown={surTouche}
      onKeyUp={(evenement) => {
        if (evenement.key === ' ') fermer();
      }}
      onBlur={fermer}
      onClick={(evenement) => evenement.preventDefault()}
      onContextMenu={(evenement) => evenement.preventDefault()}
    >
      <svg className="appui-anneau" viewBox="0 0 26 26" aria-hidden="true" focusable="false">
        <circle className="appui-anneau-piste" cx={13} cy={13} r={10} />
        <circle className="appui-anneau-progres" cx={13} cy={13} r={10} data-anim-fonctionnelle="" />
        <path className="appui-anneau-crans" d={CRANS} />
      </svg>
      {libelleCourt === undefined ? (
        <span className="bouton-libelle">{libelle}</span>
      ) : (
        <span className="bouton-libelle">
          <span className="appui-libelle-long">{libelle}</span>
          <span className="appui-libelle-court" aria-hidden="true">
            {libelleCourt}
          </span>
        </span>
      )}
    </button>
  );
}
