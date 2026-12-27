/**
 * Le meuble commun de la table à un seul téléphone : le cadre d'un écran, la
 * grille où l'on désigne quelqu'un, la carte qu'on lève, et l'horloge.
 */

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

import type { GameState, RoleId } from '@garoutom/engine';

import { AppuiLong, Bouton } from '../components/caprices/index.js';
import { CarteRole } from '../components/habit/CarteRole.js';
import { CouvreChef } from '../components/habit/CouvreChef.js';
import { atelier } from '../lib/atelier.js';
import { useNoms, useSkinId } from '../lib/partie.js';
import { useReglages } from '../lib/reglages.js';
import { vibrer } from '../lib/vibrer.js';
import { heureLocale, useLocal } from './magasin.js';
import { dire, programmer, toutTaire, type IdPhrase } from './meneur.js';
import { distribuer, type TableLocale } from './table.js';

/** La table en jeu : l'écran local ne se monte jamais sans elle. */
export function useTable(): TableLocale & { partie: GameState } {
  const table = useLocal((etat) => etat.table);
  if (table === null || table.partie === null) throw new Error('Aucune partie locale');
  return table as TableLocale & { partie: GameState };
}

/** Distribue pour de bon : une graine neuve, et le téléphone tendu au premier. */
export function distribuerLaTable(table: TableLocale): void {
  const { poser, relancer } = useLocal.getState();
  const [graine = 0] = crypto.getRandomValues(new Uint32Array(1));
  relancer();
  poser(distribuer(table, graine));
}

/**
 * Le jour, une phrase du meneur par écran ; la précédente s'efface. Un menu
 * ouvert puis refermé ne la redit pas, sauf `redire`. (La nuit programme les
 * siennes elle-même, voir `NuitLocale` : rien ne doit y être coupé.)
 */
export function useDire(
  id: IdPhrase | null,
  { enPause = false, retardMs = 300, redire = false }: { enPause?: boolean; retardMs?: number; redire?: boolean } = {},
): void {
  const skin = useSkinId();
  const dite = useRef<IdPhrase | null | undefined>(undefined);
  useEffect(() => {
    if (enPause || (!redire && dite.current === id)) return;
    dite.current = id;
    toutTaire();
    if (id !== null) programmer('phrase', retardMs, () => dire(skin, id));
  }, [id, enPause, retardMs, redire, skin]);
}

/** La cloche : tout le monde ouvre les yeux. */
export function reveiller(): void {
  atelier.aube();
  vibrer([80, 80, 80, 80, 300]);
}

/** Un écran : la question en haut, ce qu'on regarde au milieu, l'action sous le pouce. */
export function Ecran({
  nom,
  titre,
  sous,
  children,
  barre,
  centre = false,
}: {
  nom: string;
  titre: ReactNode;
  sous?: ReactNode;
  children?: ReactNode;
  barre: ReactNode;
  /** Le texte seul, au milieu, lisible depuis l'autre bout de la table. */
  centre?: boolean;
}) {
  return (
    <section className="local-ecran" data-ecran={nom} data-centre={centre ? '' : undefined}>
      <div className="local-tete">
        <h1 className="local-titre">{titre}</h1>
        {sous !== undefined && <div className="local-sous">{sous}</div>}
      </div>
      <div className="local-milieu">{children}</div>
      <div role="group" aria-label="Votre action" className="barre-pouce local-barre">
        <div className="local-boutons">{barre}</div>
      </div>
    </section>
  );
}

/**
 * Désigner quelqu'un : une grille de vivants, chacun son médaillon et son nom.
 * Personne n'y est mis à part — ni « vous », ni les loups — : la grille est la
 * même pour qui la verrait par-dessus une épaule. C'est en touchant qu'on
 * apprend pourquoi un choix ne va pas (`refus`).
 */
export function Grille({
  label,
  choisis,
  refus,
  note,
  onChoisir,
}: {
  label: string;
  choisis: readonly number[];
  refus?: (siege: number) => string | null;
  note?: (siege: number) => string | null;
  onChoisir: (siege: number) => void;
}) {
  const { partie } = useTable();
  const noms = useNoms();
  const skin = useSkinId();
  const heure = useLocal((etat) => heureLocale(etat.table));
  const { tirage: reglage } = useReglages();
  const [raison, setRaison] = useState<string | null>(null);
  const vivants = partie.players.filter((joueur) => joueur.alive);
  return (
    <div className="local-grille-boite">
      <ul
        className="local-grille"
        aria-label={label}
        data-nombre={vivants.length > 9 ? 'beaucoup' : undefined}
        style={{ '--rangs': Math.ceil(vivants.length / (vivants.length > 9 ? 3 : 2)) } as CSSProperties}
      >
        {vivants.map((joueur) => {
          const choisi = choisis.includes(joueur.seat);
          const mot = note?.(joueur.seat) ?? null;
          return (
            <li key={joueur.seat}>
              <button
                type="button"
                className="local-jeton"
                aria-pressed={choisi}
                onClick={() => {
                  const non = refus?.(joueur.seat) ?? null;
                  setRaison(non);
                  // La nuit, le téléphone est posé sur la table : il vibrerait pour tout le monde.
                  if (heure === 'jour') vibrer(non === null ? 10 : [20, 40, 20]);
                  if (non === null) onChoisir(joueur.seat);
                }}
              >
                <span className="local-medaillon" aria-hidden="true">
                  <CouvreChef
                    numero={joueur.seat + 1}
                    taille={40}
                    skin={skin}
                    tirage={heure === 'nuit' || reglage === 'cuivre' ? 'cuivre' : 'papier'}
                    className="size-full"
                  />
                </span>
                <span className="local-nom">{noms(joueur.seat)}</span>
                {choisi && <span className="sr-only"> (choisi)</span>}
                {mot !== null && <span className="local-note">{mot}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="local-raison" role="status">
        {raison ?? ''}
      </p>
    </div>
  );
}

/**
 * La carte, tenue dans sa main : face cachée tant que le pouce n'y est pas.
 * Relâcher, tourner le téléphone, changer d'application : elle retombe.
 */
export function CarteALever({ role, face, onLue }: { role: RoleId | null; face?: ReactNode; onLue: () => void }) {
  const secret = useLocal((etat) => etat.secret);
  const { montrer, cacher } = useLocal.getState();
  const lever = {
    onDebut: () => {
      montrer();
      onLue();
    },
    onFin: cacher,
  };
  return (
    <div className="local-carte" data-levee={secret ? '' : undefined}>
      {secret ? (
        role === null ? (
          <div className="local-carte-mot">{face}</div>
        ) : (
          <CarteRole role={role} retournee taille="moyenne" tirage="papier" avecDescription={false} pleineLargeur />
        )
      ) : (
        <CarteRole role={null} retournee={false} taille="moyenne" tirage="cuivre" pleineLargeur />
      )}
      <span className="local-carte-geste">
        <AppuiLong libelle="Gardez le doigt pour voir" {...lever} doublure />
      </span>
    </div>
  );
}

/** Un doigt qu'on vient de lever ne touche pas ce qui paraît dessous. */
const DOIGT_LEVE_MS = 350;

/**
 * « Passer à Tom » : il ne paraît que la carte cachée, là où était peut-être
 * le doigt. Certains téléphones envoient alors un toucher : il ne compte pas.
 */
export function BoutonPasser({ children, onPasser }: { children: ReactNode; onPasser: () => void }) {
  const paru = useRef(0);
  useEffect(() => {
    paru.current = Date.now();
  }, []);
  return (
    <Bouton
      variante="primaire"
      onClick={() => {
        if (Date.now() - paru.current >= DOIGT_LEVE_MS) onPasser();
      }}
    >
      {children}
    </Bouton>
  );
}

/** Le même geste, sur un bouton de la barre. */
export function BoutonLever({ libelle, court, onLue }: { libelle: string; court?: string; onLue: () => void }) {
  const secret = useLocal((etat) => etat.secret);
  const { montrer, cacher } = useLocal.getState();
  return (
    <AppuiLong
      libelle={secret ? 'Relâchez pour cacher' : libelle}
      libelleCourt={court}
      onDebut={() => {
        montrer();
        onLue();
      }}
      onFin={cacher}
    />
  );
}

/**
 * Une attente de `ms`, qui s'arrête quand `enPause` (menu, page derrière) et
 * repart de zéro quand `cle` change. Rend les secondes qui restent.
 */
export function useAttente(ms: number, cle: string, enPause: boolean, onFin: () => void): number {
  const fin = useRef(onFin);
  fin.current = onFin;
  const [reste, setReste] = useState(ms);
  const cleVue = useRef(cle);
  const resteRef = useRef(ms);
  if (cleVue.current !== cle) {
    cleVue.current = cle;
    resteRef.current = ms;
  }
  useEffect(() => {
    if (enPause) return;
    let avant = Date.now();
    setReste(resteRef.current);
    const minuteur = setInterval(() => {
      const maintenant = Date.now();
      resteRef.current -= maintenant - avant;
      avant = maintenant;
      if (resteRef.current <= 0) {
        clearInterval(minuteur);
        setReste(0);
        fin.current();
      } else setReste(resteRef.current);
    }, 200);
    return () => clearInterval(minuteur);
  }, [cle, enPause]);
  return Math.max(0, Math.ceil(reste / 1000));
}
