/**
 * La voix du meneur : des phrases **enregistrées à l'avance**, une par moment
 * de la partie, par univers et par voix. Rien n'est fabriqué par l'appareil.
 *
 * Un fichier posé dans `meneur/<voix>/<univers>/<phrase>.mp3` est pris tout seul. S'il
 * manque, rien ne se dit : les coups frappés, le cri, la cloche et le texte
 * mènent la partie sans lui.
 *
 * Le secret : une phrase se choisit sur ce que toute la table sait déjà — quel
 * rôle est appelé, jamais s'il vit, s'il a ouvert l'écran, ni ce qu'il a fait.
 * Une phrase commencée n'est donc jamais coupée par le geste d'un joueur ;
 * seuls la pause et le menu font taire le meneur.
 */

import { bus, contexte, lireVolume } from '@tombp/arcade';
import { create } from 'zustand';

import type { GameEvent, Winner } from '@garoutom/engine';

import type { RoleAppele } from './table.js';

/** Les voix enregistrées, dans l'ordre où on les propose ; la première est celle d'office. */
export const VOIX = [
  { id: '1-vieux-conteur', nom: 'Le vieux conteur' },
  { id: '2-conteuse', nom: 'La conteuse' },
  { id: '3-maitre-de-ceremonie', nom: 'Le maître de cérémonie' },
] as const;
export type IdVoix = (typeof VOIX)[number]['id'];
export type ChoixVoix = IdVoix | 'aucune';

export const CLE_MENEUR = 'garoutom.meneur';

export function lireChoix(): ChoixVoix {
  try {
    const range = localStorage.getItem(CLE_MENEUR);
    if (range === 'aucune') return 'aucune';
    return VOIX.find((voix) => voix.id === range)?.id ?? VOIX[0].id;
  } catch {
    return VOIX[0].id;
  }
}

/** Le choix de la voix : celui du téléphone, pas de la partie. */
export const useMeneur = create<{ voix: ChoixVoix; choisir: (voix: ChoixVoix) => void }>((set) => ({
  voix: lireChoix(),
  // La phrase en cours se finit dans sa voix ; la suivante prend la nouvelle.
  choisir: (voix) => {
    set({ voix });
    try {
      localStorage.setItem(CLE_MENEUR, voix);
    } catch {
      // Sans stockage, le choix vaut jusqu'au rechargement.
    }
  },
}));

export const PHRASES = [
  'cartes',
  'nuit-tombe',
  'cupidon-ouvre',
  'cupidon-referme',
  'serment',
  'nuit-reprend',
  'salvateur-ouvre',
  'salvateur-referme',
  'voyante-ouvre',
  'voyante-referme',
  'loup-ouvre',
  'loup-referme',
  'sorciere-ouvre',
  'sorciere-referme',
  'jour-leve',
  'aube-paisible',
  'aube-mort',
  'aube-morts',
  'election',
  'capitaine-elu',
  'debat',
  'temps-ecoule',
  'vote',
  'vote-pointez',
  'vote-condamne',
  'vote-personne',
  'grace',
  'tir',
  'tir-atteint',
  'tir-en-lair',
  'succession',
  'capitaine-successeur',
  'fin-village',
  'fin-loups',
  'fin-amoureux',
  'fin-personne',
] as const;
export type IdPhrase = (typeof PHRASES)[number];

/** L'appel d'un rôle : il ne dépend que du rôle. Vivant ou mort, c'est la même phrase. */
export function phraseDAppel(role: RoleAppele, moment: 'ouvre' | 'referme'): IdPhrase {
  return `${role}-${moment}`;
}

/** La phrase des nouvelles, sans aucun prénom : l'écran, lui, les écrit. */
export function phraseDAnnonce(evenements: readonly GameEvent[]): IdPhrase | null {
  const capitaine = evenements.find((e) => e.type === 'capitaine');
  if (capitaine !== undefined) return capitaine.from === null ? 'capitaine-elu' : 'capitaine-successeur';
  if (evenements.some((e) => e.type === 'grace')) return 'grace';
  const tir = evenements.find((e) => e.type === 'tir');
  if (tir !== undefined) return tir.target === null ? 'tir-en-lair' : 'tir-atteint';
  const vote = evenements.find((e) => e.type === 'vote');
  if (vote !== undefined) return vote.executed === null ? 'vote-personne' : 'vote-condamne';
  const morts = evenements.reduce((n, e) => n + (e.type === 'morts' ? e.deaths.length : 0), 0);
  if (morts > 0) return morts === 1 ? 'aube-mort' : 'aube-morts';
  return evenements.some((e) => e.type === 'aube-paisible') ? 'aube-paisible' : null;
}

export function phraseDeFin(vainqueur: Winner | null): IdPhrase | null {
  // Le Loup Blanc ne se joue pas à un seul téléphone.
  return vainqueur === null || vainqueur === 'loupBlanc' ? null : `fin-${vainqueur}`;
}

/* ------------------------------------------------------------------ */
/* Les fichiers                                                        */
/* ------------------------------------------------------------------ */

/** Les fichiers présents à la fabrication du site : `./meneur/<voix>/<univers>/<phrase>.mp3` → adresse. */
const FICHIERS = import.meta.glob<string>('./meneur/*/*/*.mp3', { eager: true, query: '?url', import: 'default' });

export const cleDe = (voix: IdVoix, skin: string, id: IdPhrase): string => `./meneur/${voix}/${skin}/${id}.mp3`;

/** Cette voix a-t-elle au moins une phrase dans cet univers ? */
export function estEnregistree(voix: IdVoix, skin: string): boolean {
  return PHRASES.some((id) => FICHIERS[cleDe(voix, skin, id)] !== undefined);
}

/** La phrase qui fait entendre une voix avant de la choisir. */
const EXTRAIT: IdPhrase = 'nuit-tombe';
export function aUnExtrait(voix: IdVoix, skin: string): boolean {
  return FICHIERS[cleDe(voix, skin, EXTRAIT)] !== undefined;
}

/** Les fichiers chargés, pas encore lisibles : le son du navigateur n'existe qu'après un premier toucher. */
const charges = new Map<string, Promise<ArrayBuffer | null>>();
/** Les phrases prêtes à jouer ; `null` : fichier illisible, on n'insiste pas. */
const pretes = new Map<string, AudioBuffer | null>();

function charger(cle: string): Promise<ArrayBuffer | null> {
  const deja = charges.get(cle);
  if (deja !== undefined) return deja;
  const adresse = FICHIERS[cle];
  if (adresse === undefined) return Promise.resolve(null);
  const charge = fetch(adresse)
    .then((reponse) => (reponse.ok ? reponse.arrayBuffer() : null))
    .catch(() => null)
    .then((octets) => {
      // Un échec de réseau se retente au prochain préchargement.
      if (octets === null) charges.delete(cle);
      return octets;
    });
  charges.set(cle, charge);
  return charge;
}

async function preparer(cle: string): Promise<AudioBuffer | null> {
  const prete = pretes.get(cle);
  if (prete !== undefined) return prete;
  const octets = await charger(cle);
  const ctx = contexte();
  if (octets === null || ctx === null) return null;
  // Deux demandes à la fois : la première a pu finir pendant l'attente.
  const entreTemps = pretes.get(cle);
  if (entreTemps !== undefined) return entreTemps;
  try {
    // Le décodage vide les octets qu'on lui donne : on lui en prête une copie.
    const son = await ctx.decodeAudioData(octets.slice(0));
    pretes.set(cle, son);
    charges.delete(cle);
    return son;
  } catch {
    pretes.set(cle, null);
    return null;
  }
}

/**
 * Charge les phrases de la voix choisie dans cet univers, et elles seules :
 * ensuite, plus besoin de réseau. Celles d'une autre voix sont oubliées.
 * Rend de quoi attendre qu'elles soient prêtes, `null` s'il n'y en a pas.
 */
export function prechargerMeneur(voix: ChoixVoix, skin: string): Promise<unknown> | null {
  const voulues = new Set(voix === 'aucune' ? [] : PHRASES.map((id) => cleDe(voix, skin, id)));
  for (const memoire of [charges, pretes]) {
    for (const cle of memoire.keys()) if (!voulues.has(cle)) memoire.delete(cle);
  }
  const presentes = [...voulues].filter((cle) => FICHIERS[cle] !== undefined);
  return presentes.length === 0 ? null : Promise.all(presentes.map(preparer));
}

/** La durée d'une phrase dans la voix choisie ; 0 si elle ne se dira pas. */
export function dureePhrase(skin: string, id: IdPhrase): number {
  const { voix } = useMeneur.getState();
  if (voix === 'aucune') return 0;
  return Math.ceil((pretes.get(cleDe(voix, skin, id))?.duration ?? 0) * 1_000);
}

/* ------------------------------------------------------------------ */
/* La lecture                                                          */
/* ------------------------------------------------------------------ */

/** Une phrase qui n'est pas prête dans ce délai ne se dit plus : son moment est passé. */
const RETARD_MAX_MS = 600;

/** Ce que la table attend d'entendre : un seul de chaque à la fois. */
type SonPrevu = 'signal' | 'phrase' | 'rappel' | 'berceuse';

let enCours: AudioBufferSourceNode | null = null;
/** Le numéro de la dernière phrase demandée : une plus ancienne, encore en chargement, s'efface. */
let demande = 0;
const minuteurs = new Map<SonPrevu, ReturnType<typeof setTimeout>>();

function couper(): void {
  demande += 1;
  try {
    enCours?.stop();
  } catch {
    /* déjà finie */
  }
  enCours = null;
}

/** Dit une phrase dans la voix choisie, si le volume et le fichier le permettent. */
export function dire(skin: string, id: IdPhrase): void {
  const { voix } = useMeneur.getState();
  couper();
  if (voix !== 'aucune') jouer(cleDe(voix, skin, id), RETARD_MAX_MS);
}

/** Fait entendre une voix, choisie ou non : une seule phrase, chargée à la demande. */
export function ecouter(voix: IdVoix, skin: string): void {
  couper();
  jouer(cleDe(voix, skin, EXTRAIT), Infinity);
}

function jouer(cle: string, retardMax: number): void {
  if (lireVolume() <= 0 || FICHIERS[cle] === undefined) return;
  const numero = demande;
  const depart = Date.now();
  void preparer(cle).then((son) => {
    const ctx = contexte();
    // Le bus porte le volume réglé par le joueur.
    const sortie = bus();
    if (son === null || ctx === null || sortie === null) return;
    if (numero !== demande || Date.now() - depart > retardMax) return;
    try {
      const source = ctx.createBufferSource();
      source.buffer = son;
      source.connect(sortie);
      source.onended = () => {
        source.disconnect();
        if (enCours === source) enCours = null;
      };
      source.start();
      enCours = source;
    } catch {
      /* une phrase ratée ne casse pas la nuit */
    }
  });
}

/**
 * Un son prévu dans `ms`. Il ne dépend plus de l'écran qui l'a demandé : la
 * nuit, un joueur qui finit vite ne doit pas faire taire la suite de l'appel —
 * toute la table l'entendrait. Prévu deux fois, il ne sonne qu'une : le
 * dernier prévu remplace celui du même nom.
 */
export function programmer(nom: SonPrevu, ms: number, son: () => void): void {
  clearTimeout(minuteurs.get(nom));
  minuteurs.set(
    nom,
    setTimeout(() => {
      minuteurs.delete(nom);
      son();
    }, ms),
  );
}

/** La pause, le menu, la sortie : plus rien de prévu, plus rien de dit. */
export function toutTaire(): void {
  for (const minuteur of minuteurs.values()) clearTimeout(minuteur);
  minuteurs.clear();
  couper();
}
