/**
 * Les densités de la place (SPEC § 5.1.1, § 5.16) : de 6 à 18 joueurs, aucun
 * défilement pour voter.
 *
 * | densité | joueurs                                  | colonnes | cellule   | m  | écart |
 * |---------|------------------------------------------|----------|-----------|----|-------|
 * | D1      | 6-8                                      | 3        | 114 × 124 | 72 | 8     |
 * | D2      | 9-12                                     | 4        | 85 × 104  | 60 | 6 / 8 |
 * | D3      | 13-18                                    | 5        | 68 × 88   | 48 | 4     |
 * | D4      | tous, fil ouvert ou largeur < 360        | 5        | 56-68 × 76| 40 | 4 / 3 |
 *
 * Hauteurs à 390 × 844 (zone utile de 399) : D1 à 8 = 388 ; D2 à 12 = 328 ;
 * D3 à 18 = 364 ; D4 à 18 = 313 (la spec dit 316 ; le gabarit ne donne à la
 * place, fil ouvert au tiers, que 315 px rembourrage compris : les rangées
 * de D4 se serrent à 3 px et la grille reprend le rembourrage de la zone).
 *
 * Desktop, le cercle autour du pupitre : m 92 (cellule 140 de large) jusqu'à
 * 8 joueurs, m 76 (124) jusqu'à 12, m 58 (104) au-delà.
 */

export type Densite = 'D1' | 'D2' | 'D3' | 'D4';

export interface MesuresDensite {
  colonnes: number;
  /** Hauteur fixe d'une cellule. */
  hauteur: number;
  /** Diamètre du médaillon. */
  medaillon: number;
  /** Écart entre deux colonnes, et entre deux rangées. */
  ecartX: number;
  ecartY: number;
  /** Air au-dessus du médaillon, dans la cellule. */
  haut: number;
  /** Corps et interligne du nom. */
  nom: { taille: number; ligne: number };
  /** Hauteur de la ligne de statut (12 px). */
  statut: number;
  /** Le cartouche d'un mort dit son rôle en entier (larges cellules) ou son camp. */
  roleEntier: boolean;
  /** La cellule est trop étroite pour « votre choix » : « choisi » suffit. */
  motCourt?: boolean;
}

export const DENSITES: Readonly<Record<Densite, MesuresDensite>> = {
  D1: { colonnes: 3, hauteur: 124, medaillon: 72, ecartX: 8, ecartY: 8, haut: 9, nom: { taille: 15, ligne: 20 }, statut: 16, roleEntier: true },
  D2: { colonnes: 4, hauteur: 104, medaillon: 60, ecartX: 6, ecartY: 8, haut: 6, nom: { taille: 15, ligne: 18 }, statut: 14, roleEntier: true },
  D3: { colonnes: 5, hauteur: 88, medaillon: 48, ecartX: 4, ecartY: 4, haut: 5, nom: { taille: 14, ligne: 16 }, statut: 16, roleEntier: false },
  D4: { colonnes: 5, hauteur: 76, medaillon: 40, ecartX: 4, ecartY: 3, haut: 2, nom: { taille: 14, ligne: 16 }, statut: 16, roleEntier: false },
};

/** La densité d'une place de `joueurs`, selon la table et l'écran. */
export function densitePour(joueurs: number, options: { filOuvert?: boolean; etroit?: boolean } = {}): Densite {
  if (options.filOuvert === true || options.etroit === true) return 'D4';
  if (joueurs <= 8) return 'D1';
  if (joueurs <= 12) return 'D2';
  return 'D3';
}

/** Les jetons ne grossissent pas au-delà : la place reste une place, pas une affiche. */
const MEDAILLON_MAX = 92;
/** Une cellule plus étroite ne laisse plus lire un nom, ni poser un pouce. */
const CELLULE_MIN = 54;

/**
 * Au téléphone, la place se règle sur ce qu'elle a **vraiment** — barre du
 * navigateur dépliée, petit écran, téléphone couché : le nombre de colonnes
 * qui donne les plus gros jetons, tous entiers, sans défilement. À médaillon
 * voisin, la cellule la plus large l'emporte : les noms y tiennent mieux.
 */
export function mesuresPour(joueurs: number, largeur: number, hauteur: number): MesuresDensite {
  let mieux: { note: number; mesures: MesuresDensite } | null = null;
  for (let colonnes = 3; colonnes <= 9; colonnes += 1) {
    const rangees = Math.ceil(Math.max(1, joueurs) / colonnes);
    const ecartX = colonnes >= 5 ? 4 : 8;
    const ecartY = rangees >= 4 ? 2 : 6;
    const cellule = (largeur - (colonnes - 1) * ecartX) / colonnes;
    if (cellule < CELLULE_MIN && colonnes > 3) break;
    const dispo = Math.floor((hauteur - (rangees - 1) * ecartY) / rangees);
    const nom = cellule >= 78 ? { taille: 16, ligne: 20 } : { taille: 14, ligne: 17 };
    const haut = 8;
    // La ligne de statut ne cède que si le jeton deviendrait trop petit pour elle.
    for (const statut of [18, 0]) {
      const place = Math.min(MEDAILLON_MAX, dispo - haut - 3 - nom.ligne - statut, cellule - 14);
      const medaillon = Math.max(26, Math.floor(place));
      const note = Math.min(medaillon, 80) + Math.min(cellule, 110) * 0.15 - (statut === 0 ? 14 : 0) - (place < 26 ? 100 : 0);
      if (mieux !== null && mieux.note >= note) continue;
      mieux = {
        note,
        mesures: {
          colonnes,
          hauteur: Math.max(44, Math.min(dispo, haut + medaillon + 3 + nom.ligne + statut + 6)),
          medaillon,
          ecartX,
          ecartY,
          haut,
          nom,
          statut,
          roleEntier: cellule >= 104,
          motCourt: cellule < 84,
        },
      };
    }
  }
  return mieux?.mesures ?? DENSITES.D4;
}

/** La hauteur que prend la grille entière : elle tient toujours dans les 399 px utiles. */
export function hauteurDeGrille(joueurs: number, densite: Densite): number {
  const m = DENSITES[densite];
  const rangees = Math.ceil(Math.max(0, joueurs) / m.colonnes);
  return rangees === 0 ? 0 : rangees * m.hauteur + (rangees - 1) * m.ecartY;
}

/** Le cercle desktop : la cellule et le médaillon selon la table. */
export function jetonDuCercle(joueurs: number): { largeur: number; medaillon: number; hauteur: number } {
  if (joueurs <= 8) return { largeur: 140, medaillon: 92, hauteur: 142 };
  return joueurs <= 12 ? { largeur: 124, medaillon: 76, hauteur: 126 } : { largeur: 104, medaillon: 58, hauteur: 108 };
}

/** Les jetons à essayer, du plus grand au plus petit : le premier qui tient autour du pupitre l'emporte. */
export function jetonsDuCercle(joueurs: number): { largeur: number; medaillon: number; hauteur: number }[] {
  const voulu = jetonDuCercle(joueurs);
  return [
    voulu,
    ...[jetonDuCercle(12), jetonDuCercle(18), { largeur: 92, medaillon: 52, hauteur: 100 }].filter(
      (jeton) => jeton.largeur < voulu.largeur,
    ),
  ];
}

/** La zone utile de la place, mobile (SPEC § 7.1). */
export const PLACE_UTILE = 399;
