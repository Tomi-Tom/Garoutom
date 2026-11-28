/**
 * Les petites mécaniques du français que les écrans appliquent aux mots des
 * skins : un nom de rôle ou de camp porte son article (« le capitaine »,
 * « les Titans »), et la phrase qui l'accueille doit s'y plier — majuscule en
 * tête, contraction après « de », accord du verbe au pluriel.
 */

/** La première lettre en capitale : « le capitaine » → « Le capitaine ». */
export function capitale(texte: string): string {
  return texte.charAt(0).toLocaleUpperCase('fr') + texte.slice(1);
}

/** La première lettre en minuscule : « Nuit 2 » au milieu d'un statut, « Sonder Anna » après « Confirmer : ». */
export function minuscule(texte: string): string {
  return texte.charAt(0).toLocaleLowerCase('fr') + texte.slice(1);
}

/** « de » devant un groupe à article : « du capitaine », « de la Voyante », « des Titans », « de l’Ancien ». */
export function de(groupe: string): string {
  if (/^le\s/i.test(groupe)) return `du ${groupe.slice(3)}`;
  if (/^les\s/i.test(groupe)) return `des ${groupe.slice(4)}`;
  return `de ${groupe}`;
}

/** Vrai quand le groupe est au pluriel (« les managers », « les forces de l’ordre »). */
export function estPluriel(groupe: string): boolean {
  return /^les\s/i.test(groupe);
}

/** La forme du verbe (ou de la tournure) qui s'accorde avec le groupe. */
export function accord(groupe: string, singulier: string, pluriel: string): string {
  return estPluriel(groupe) ? pluriel : singulier;
}

/**
 * Une légende entre guillemets français, espaces insécables comprises : le
 * « » ne reste jamais seul en bout de ligne. Les guillemets que le texte
 * porterait déjà ne se doublent pas.
 */
export function guillemets(texte: string): string {
  return `«\u00a0${texte.replace(/^[«\s]+|[»\s]+$/g, '')}\u00a0»`;
}
