/**
 * La table à un seul téléphone : le meneur de jeu, sans écran ni horloge.
 *
 * Le moteur est celui de la partie en ligne, règles comprises ; ce fichier ne
 * dit que **dans quel ordre le téléphone parle**. En ligne, tous les rôles de
 * la nuit jouent en même temps, chacun chez soi. Ici il n'y a qu'un écran : on
 * les appelle l'un après l'autre, comme un meneur, et leurs choix entrent dans
 * la même étape du moteur.
 *
 * Trois lois :
 * - un rôle de la composition est **toujours appelé**, même mort : sauter son
 *   tour dirait à toute la table qu'il n'est plus là ;
 * - un secret ne s'inscrit jamais dans une étape publique : l'étape dit quel
 *   rôle on appelle, jamais qui le porte ;
 * - tout est sérialisable : la table entière se range et se reprend.
 */

import {
  applyAction,
  campEffectif,
  createGame,
  DAY_SECONDS,
  DEFAULT_OPTIONS,
  livingPack,
  livingSeats,
  MAX_PLAYERS,
  MIN_PLAYERS,
  NIGHT_SECONDS,
  sanitizeOptions,
  SPECIAL_ROLES,
  timeoutPhase,
  type Action,
  type GameEvent,
  type GameOptions,
  type GameState,
  type SpecialRoleId,
  type Step,
} from '@garoutom/engine';

/** Les rôles que le téléphone appelle la nuit, dans l'ordre où il les appelle. */
export const APPELS = ['cupidon', 'salvateur', 'voyante', 'loup', 'sorciere'] as const;
export type RoleAppele = (typeof APPELS)[number];

/** Le signal de chaque rôle : un nombre de coups. La meute, elle, a son cri. */
export const COUPS: Record<RoleAppele, number> = { cupidon: 1, salvateur: 2, voyante: 3, sorciere: 4, loup: 0 };

export type Etape =
  /** Le téléphone passe de main en main : chacun lit sa carte. */
  | { k: 'cartes'; siege: number }
  /** Tout le monde ferme les yeux ; `ensuite` est le premier rôle appelé. */
  | { k: 'endormir'; ensuite: RoleAppele }
  /** On appelle un rôle. `fantomeMs` : personne ne répondra, le tour dure quand même. */
  | { k: 'appel'; role: RoleAppele; fantomeMs: number | null }
  /** La Voyante a sondé : la carte vue attend derrière un geste, jamais à découvert. */
  | { k: 'vision'; cible: number; ensuite: RoleAppele | null }
  /** Le rôle referme les yeux, avant l'appel suivant (ou l'aube). */
  | { k: 'rendormir'; role: RoleAppele; ensuite: RoleAppele | null }
  /** Cupidon a tiré : chacun apprend, au creux de la main, s'il est lié. */
  | { k: 'lies'; siege: number }
  /** L'aube : on rouvre les yeux, rien n'est encore dit. */
  | { k: 'aube' }
  /** Ce qui vient de se passer, lu à voix haute. */
  | { k: 'annonce'; evenements: GameEvent[] }
  | { k: 'election' }
  | { k: 'debat'; resteS: number }
  /** Le vote à main levée ; `voix[i]` est ce qu'a désigné le i-ème votant. */
  | { k: 'vote'; voix: (number | null)[] }
  | { k: 'tir' }
  | { k: 'succession' }
  | { k: 'fin' };

export interface TableLocale {
  v: 1;
  /** Les prénoms, dans l'ordre où l'on est assis. */
  noms: string[];
  options: GameOptions;
  /** La voix du meneur, quand l'univers en a une d'enregistrée. */
  meneur: boolean;
  /** `null` : on prépare la table. */
  partie: GameState | null;
  etape: Etape | null;
  /** Les évènements de la nuit, gardés jusqu'à l'aube. */
  nuit: GameEvent[];
}

/* ------------------------------------------------------------------ */
/* La préparation                                                      */
/* ------------------------------------------------------------------ */

/** Les réglages d'une table à un téléphone : les rôles de base, la parole de vive voix. */
export function optionsLocales(brut: unknown = {}): GameOptions {
  const lues = sanitizeOptions({ ...DEFAULT_OPTIONS, tempsNuit: 60, ...(typeof brut === 'object' ? brut : {}) });
  return {
    ...lues,
    roles: lues.roles.filter((role) => (SPECIAL_ROLES as readonly string[]).includes(role)),
    capitaineAvantNuit1: false,
    chat: false,
    abandon: false,
    revelerRoles: true,
    mortsVoientTout: false,
    tempsNuit: Math.max(NIGHT_SECONDS.min, lues.tempsNuit),
    tempsJour: Math.min(DAY_SECONDS.max, lues.tempsJour),
  };
}

export function tableVide(): TableLocale {
  return { v: 1, noms: [], options: optionsLocales(), meneur: true, partie: null, etape: null, nuit: [] };
}

/** Les prénoms écrits, sans les lignes vides. */
export function nomsEcrits(noms: readonly string[]): string[] {
  return noms.map((nom) => nom.replace(/\s+/g, ' ').trim()).filter((nom) => nom !== '');
}

/** Ce qui empêche de distribuer, en toutes lettres ; `null` : on peut. */
export function manqueDesNoms(noms: readonly string[]): string | null {
  const ecrits = nomsEcrits(noms);
  if (ecrits.length < MIN_PLAYERS) {
    const manque = MIN_PLAYERS - ecrits.length;
    return manque === 1 ? 'Il manque un prénom : on joue à six au moins.' : `Il manque ${String(manque)} prénoms : on joue à six au moins.`;
  }
  if (ecrits.length > MAX_PLAYERS) return `Dix-huit joueurs au plus : retirez-en ${String(ecrits.length - MAX_PLAYERS)}.`;
  const vus = new Set<string>();
  for (const nom of ecrits) {
    const cle = nom.toLocaleLowerCase('fr');
    if (vus.has(cle)) return `Deux joueurs s’appellent ${nom} : ajoutez une lettre à l’un des deux.`;
    vus.add(cle);
  }
  return null;
}

/** Distribue les cartes et tend le téléphone au premier. */
export function distribuer(table: TableLocale, graine: number): TableLocale {
  const noms = nomsEcrits(table.noms);
  const options = optionsLocales(table.options);
  const { state } = createGame({ players: noms.length, options }, graine);
  return { ...table, noms, options, partie: state, etape: { k: 'cartes', siege: 0 }, nuit: [] };
}

/* ------------------------------------------------------------------ */
/* Lectures                                                            */
/* ------------------------------------------------------------------ */

function partieDe(table: TableLocale): GameState {
  if (table.partie === null) throw new Error('Aucune partie en cours');
  return table.partie;
}

/** Les rôles que cette nuit appelle — morts compris, tant qu'ils sont dans la composition. */
export function appelsDeLaNuit(partie: GameState): RoleAppele[] {
  return APPELS.filter((role) => (role !== 'cupidon' || partie.day === 1) && partie.players.some((p) => p.role === role));
}

/** Les vivants qui répondent à cet appel. */
export function siegesAppeles(partie: GameState, role: RoleAppele): number[] {
  if (role === 'loup') return livingPack(partie);
  return partie.players.filter((p) => p.alive && p.role === role).map((p) => p.seat);
}

/** Le téléphone appelle-t-il dans le vide ? */
export function estFantome(partie: GameState, role: RoleAppele): boolean {
  return siegesAppeles(partie, role).length === 0;
}

/** Ceux qui votent aujourd'hui, dans l'ordre de la table. */
export function votants(partie: GameState): number[] {
  return partie.players
    .filter((p) => p.alive && p.canVote && (partie.votants === null || partie.votants.includes(p.seat)))
    .map((p) => p.seat);
}

/** Les voix déjà relevées, par accusé ; celle du capitaine compte double. */
export function compter(partie: GameState, voix: readonly (number | null)[]): Map<number, number> {
  const qui = votants(partie);
  const compte = new Map<number, number>();
  voix.forEach((cible, rang) => {
    if (cible === null) return;
    const poids = qui[rang] === partie.captain ? 2 : 1;
    compte.set(cible, (compte.get(cible) ?? 0) + poids);
  });
  return compte;
}

/** Pourquoi ce rôle ne peut pas désigner ce vivant ; `null` : il peut. */
export function refus(partie: GameState, role: RoleAppele, siege: number): string | null {
  const joueur = partie.players[siege];
  if (joueur === undefined || !joueur.alive) return 'Cette personne n’est plus en vie.';
  switch (role) {
    case 'voyante':
      return joueur.role === 'voyante' ? 'C’est vous : sondez quelqu’un d’autre.' : null;
    case 'salvateur':
      return partie.lastProtected === siege ? 'Vous l’avez déjà protégé·e la nuit dernière.' : null;
    case 'loup':
      return campEffectif(joueur) === 'loups' ? 'Les loups ne se mangent pas entre eux.' : null;
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ */
/* Le fil                                                              */
/* ------------------------------------------------------------------ */

/** L'écran que la phase du moteur appelle, une fois les nouvelles lues. */
function etapeDeLaPhase(partie: GameState): Etape {
  switch (partie.phase.kind) {
    case 'revelation':
    case 'voleur':
      return { k: 'cartes', siege: 0 };
    case 'nuit':
      return { k: 'endormir', ensuite: appelsDeLaNuit(partie)[0] ?? 'loup' };
    case 'election':
      return { k: 'election' };
    case 'jour':
      return { k: 'debat', resteS: partie.options.tempsJour };
    case 'chasseur':
    case 'bouc':
      return { k: 'tir' };
    case 'succession':
      return { k: 'succession' };
    case 'fin':
      return { k: 'fin' };
  }
}

/** Un évènement que la table doit entendre — les changements d'heure, l'écran les dit lui-même. */
function seLit(evenement: GameEvent): boolean {
  return evenement.type !== 'phase' && evenement.type !== 'debut';
}

/** Après un pas du moteur en plein jour : les nouvelles d'abord, puis la suite. */
function apres(table: TableLocale, pas: Step): TableLocale {
  const evenements = pas.events.filter(seLit);
  return {
    ...table,
    partie: pas.state,
    etape: evenements.length > 0 ? { k: 'annonce', evenements } : etapeDeLaPhase(pas.state),
  };
}

/**
 * Un appel ne se referme jamais, à l'oreille, avant ce délai : ses signaux
 * sont alors tous passés, que quelqu'un ait répondu ou non.
 */
export const APPEL_MIN_MS = 12_000;

/** L'appel d'un rôle ; sans personne pour répondre, il dure entre 12 et 32 s (`hasard` de 0 à 1). */
function appeler(partie: GameState, role: RoleAppele, hasard: number): Etape {
  return { k: 'appel', role, fantomeMs: estFantome(partie, role) ? APPEL_MIN_MS + Math.round(hasard * 20_000) : null };
}

/** L'action jouée par le rôle appelé : ses choix entrent dans l'étape de nuit du moteur. */
export type Reponse =
  | { role: 'cupidon'; a: number; b: number }
  | { role: 'salvateur' | 'voyante'; cible: number }
  | { role: 'loup'; cible: number | null }
  | { role: 'sorciere'; sauver: boolean; tuer: number | null };

function actionDe(reponse: Reponse): Action {
  switch (reponse.role) {
    case 'cupidon':
      return { type: 'cupidon', a: reponse.a, b: reponse.b };
    case 'salvateur':
      return { type: 'proteger', target: reponse.cible };
    case 'voyante':
      return { type: 'sonder', target: reponse.cible };
    case 'loup':
      return { type: 'devorer', target: reponse.cible };
    case 'sorciere':
      return { type: 'sorciere', save: reponse.sauver, kill: reponse.tuer };
  }
}

/**
 * Le rôle appelé a fini — ou son temps est passé (`reponse` nulle : qui n'agit
 * pas n'agit pas). La meute n'a qu'un écran : son choix vaut pour chacun de
 * ses membres. L'étape du moteur se clôt après elle, puis après la Sorcière.
 */
export function clore(table: TableLocale, reponse: Reponse | null): TableLocale {
  const etape = table.etape;
  let partie = partieDe(table);
  if (etape?.k !== 'appel' || partie.phase.kind !== 'nuit') return table;
  const { role } = etape;
  const nuit = [...table.nuit];
  const seq = partie.phaseSeq;

  if (reponse !== null && reponse.role === role) {
    for (const siege of siegesAppeles(partie, role)) {
      const pas = applyAction(partie, actionDe(reponse), siege);
      partie = pas.state;
      nuit.push(...pas.events);
    }
  }
  // La meute ferme l'étape où tous ont joué, la Sorcière la sienne : ce qui
  // reste ouvert (un rôle resté muet, ou mort) se clôt comme au temps écoulé.
  const derniereDeLEtape = role === 'loup' || role === 'sorciere';
  if (derniereDeLEtape && partie.phaseSeq === seq) {
    const pas = timeoutPhase(partie, seq);
    partie = pas.state;
    nuit.push(...pas.events);
  }

  const appels = appelsDeLaNuit(table.partie ?? partie);
  const suivant = appels[appels.indexOf(role) + 1] ?? null;
  // Le sondage est joué, donc gardé : recharger la page ne rend pas un second essai.
  if (reponse?.role === 'voyante' && role === 'voyante') {
    return { ...table, partie, nuit, etape: { k: 'vision', cible: reponse.cible, ensuite: suivant } };
  }
  return { ...table, partie, nuit, etape: { k: 'rendormir', role, ensuite: suivant } };
}

/** Passe à l'écran suivant : le bouton du bas, ou la fin d'une attente. */
export function continuer(table: TableLocale, hasard = 0.5): TableLocale {
  const etape = table.etape;
  if (etape === null) return table;
  const partie = partieDe(table);
  switch (etape.k) {
    case 'cartes': {
      if (etape.siege + 1 < partie.players.length) return { ...table, etape: { k: 'cartes', siege: etape.siege + 1 } };
      // Tout le monde a lu sa carte : la nuit tombe.
      let courante = partie;
      for (const joueur of partie.players) courante = applyAction(courante, { type: 'pret' }, joueur.seat).state;
      return { ...table, partie: courante, etape: etapeDeLaPhase(courante), nuit: [] };
    }
    case 'endormir':
      return { ...table, etape: appeler(partie, etape.ensuite, hasard) };
    case 'vision':
      return { ...table, etape: { k: 'rendormir', role: 'voyante', ensuite: etape.ensuite } };
    case 'rendormir':
      // La flèche de Cupidon se découvre avant que la nuit ne reprenne.
      if (etape.role === 'cupidon') return { ...table, etape: { k: 'lies', siege: 0 } };
      return { ...table, etape: etape.ensuite === null ? { k: 'aube' } : appeler(partie, etape.ensuite, hasard) };
    case 'lies': {
      if (etape.siege + 1 < partie.players.length) return { ...table, etape: { k: 'lies', siege: etape.siege + 1 } };
      const appels = appelsDeLaNuit(partie);
      return { ...table, etape: { k: 'endormir', ensuite: appels[appels.indexOf('cupidon') + 1] ?? 'loup' } };
    }
    case 'aube':
      return { ...table, nuit: [], etape: { k: 'annonce', evenements: table.nuit.filter(seLit) } };
    case 'annonce':
      return { ...table, etape: etapeDeLaPhase(partie) };
    case 'debat':
      return { ...table, etape: { k: 'vote', voix: [] } };
    default:
      return table;
  }
}

/** Le village a choisi son capitaine : la main levée se compte à la table. */
export function elire(table: TableLocale, elu: number): TableLocale {
  const partie = partieDe(table);
  if (partie.phase.kind !== 'election') return table;
  let pas: Step = { state: partie, events: [] };
  const evenements: GameEvent[] = [];
  for (const siege of livingSeats(partie)) {
    pas = applyAction(pas.state, { type: 'voter', target: elu }, siege);
    evenements.push(...pas.events);
  }
  return apres(table, { state: pas.state, events: evenements });
}

/** Relève la voix du votant suivant (`null` : il s'abstient). */
export function releverVoix(table: TableLocale, cible: number | null): TableLocale {
  const etape = table.etape;
  if (etape?.k !== 'vote' || etape.voix.length >= votants(partieDe(table)).length) return table;
  return { ...table, etape: { k: 'vote', voix: [...etape.voix, cible] } };
}

/** Reprend la dernière voix relevée. */
export function reprendreVoix(table: TableLocale): TableLocale {
  const etape = table.etape;
  return etape?.k === 'vote' ? { ...table, etape: { k: 'vote', voix: etape.voix.slice(0, -1) } } : table;
}

/** Toutes les voix sont relevées : le moteur les compte. */
export function depouiller(table: TableLocale): TableLocale {
  const etape = table.etape;
  const partie = partieDe(table);
  if (etape?.k !== 'vote' || partie.phase.kind !== 'jour') return table;
  const seq = partie.phaseSeq;
  let courante = partie;
  const evenements: GameEvent[] = [];
  votants(partie).forEach((siege, rang) => {
    const pas = applyAction(courante, { type: 'voter', target: etape.voix[rang] ?? null }, siege);
    courante = pas.state;
    evenements.push(...pas.events);
  });
  if (courante.phaseSeq === seq) {
    // Plus personne n'a le droit de voter : le jour s'achève de lui-même.
    const pas = timeoutPhase(courante, seq);
    courante = pas.state;
    evenements.push(...pas.events);
  }
  return apres(table, { state: courante, events: evenements });
}

/** Le Chasseur tombé tire (`null` : en l'air). */
export function tirer(table: TableLocale, cible: number | null): TableLocale {
  const partie = partieDe(table);
  if (partie.phase.kind !== 'chasseur') return table;
  return apres(table, applyAction(partie, { type: 'tirer', target: cible }, partie.phase.seat));
}

/** Le capitaine tombé passe son brassard. */
export function succeder(table: TableLocale, cible: number): TableLocale {
  const partie = partieDe(table);
  if (partie.phase.kind !== 'succession') return table;
  return apres(table, applyAction(partie, { type: 'successeur', target: cible }, partie.phase.seat));
}

/** La partie est rangée ; les prénoms et les réglages restent. */
export function ranger(table: TableLocale): TableLocale {
  return { ...table, partie: null, etape: null, nuit: [] };
}

/** Les rôles de base que l'hôte peut choisir, dans l'ordre du moteur. */
export const ROLES_LOCAUX: readonly SpecialRoleId[] = SPECIAL_ROLES;
