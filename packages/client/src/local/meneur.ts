/**
 * La voix du meneur : des phrases **enregistrées à l'avance**, une par moment
 * de la partie et par univers. Rien n'est fabriqué par l'appareil.
 *
 * Un fichier posé dans `meneur/<univers>/<phrase>.mp3` est pris tout seul. S'il
 * manque, rien ne se dit : les coups frappés, le cri, la cloche et le texte
 * mènent la partie sans lui.
 *
 * Le secret : une phrase se choisit sur ce que toute la table sait déjà — quel
 * rôle est appelé, jamais s'il vit, s'il a ouvert l'écran, ni ce qu'il a fait.
 * Une phrase commencée n'est donc jamais coupée par le geste d'un joueur ;
 * seuls la pause et le menu font taire le meneur.
 */

import { bus, contexte, lireVolume } from '@tombp/arcade';

import type { GameEvent, Winner } from '@garoutom/engine';

import { useLocal } from './magasin.js';
import type { RoleAppele } from './table.js';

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

/** Les fichiers présents à la fabrication du site : `./meneur/<univers>/<phrase>.mp3` → adresse. */
const FICHIERS = import.meta.glob<string>('./meneur/*/*.mp3', { eager: true, query: '?url', import: 'default' });

const cleDe = (skin: string, id: IdPhrase): string => `./meneur/${skin}/${id}.mp3`;

/** Cet univers a-t-il au moins une phrase enregistrée ? */
export function aUneVoix(skin: string): boolean {
  return PHRASES.some((id) => FICHIERS[cleDe(skin, id)] !== undefined);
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

/** Charge toutes les phrases d'un univers : ensuite, plus besoin de réseau. */
export function prechargerMeneur(skin: string): void {
  for (const id of PHRASES) {
    const cle = cleDe(skin, id);
    if (FICHIERS[cle] !== undefined) void preparer(cle);
  }
}

/* ------------------------------------------------------------------ */
/* La lecture                                                          */
/* ------------------------------------------------------------------ */

/** Une phrase qui n'est pas prête dans ce délai ne se dit plus : son moment est passé. */
const RETARD_MAX_MS = 600;

let enCours: AudioBufferSourceNode | null = null;
/** Le numéro de la dernière phrase demandée : une plus ancienne, encore en chargement, s'efface. */
let demande = 0;
const minuteurs = new Set<ReturnType<typeof setTimeout>>();

function couper(): void {
  demande += 1;
  try {
    enCours?.stop();
  } catch {
    /* déjà finie */
  }
  enCours = null;
}

/** Dit une phrase, si le réglage, le volume et le fichier le permettent. */
export function dire(skin: string, id: IdPhrase): void {
  couper();
  const cle = cleDe(skin, id);
  if (useLocal.getState().table?.meneur === false || lireVolume() <= 0 || FICHIERS[cle] === undefined) return;
  const numero = demande;
  const depart = Date.now();
  void preparer(cle).then((son) => {
    const ctx = contexte();
    // Le bus porte le volume réglé par le joueur.
    const sortie = bus();
    if (son === null || ctx === null || sortie === null) return;
    if (numero !== demande || Date.now() - depart > RETARD_MAX_MS) return;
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
 * toute la table l'entendrait.
 */
export function programmer(ms: number, son: () => void): void {
  const minuteur = setTimeout(() => {
    minuteurs.delete(minuteur);
    son();
  }, ms);
  minuteurs.add(minuteur);
}

/** La pause, le menu, la sortie : plus rien de prévu, plus rien de dit. */
export function toutTaire(): void {
  for (const minuteur of minuteurs) clearTimeout(minuteur);
  minuteurs.clear();
  couper();
}
