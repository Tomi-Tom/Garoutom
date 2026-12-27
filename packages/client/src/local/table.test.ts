import { describe, expect, it } from 'vitest';

import { compositionFor, type GameState, type RoleId } from '@garoutom/engine';

import {
  appelsDeLaNuit,
  clore,
  compter,
  continuer,
  depouiller,
  distribuer,
  elire,
  estFantome,
  manqueDesNoms,
  optionsLocales,
  ranger,
  refus,
  releverVoix,
  reprendreVoix,
  siegesAppeles,
  succeder,
  tableVide,
  tirer,
  votants,
  type Reponse,
  type TableLocale,
} from './table.js';

const NOMS = ['Léa', 'Tom', 'Ana', 'Hugo', 'Inès', 'Paul', 'Zoé', 'Max', 'Lou', 'Sam', 'Eva', 'Noé', 'Jade', 'Théo', 'Mia', 'Luc', 'Nina', 'Axel'];

function table(n: number, options: Record<string, unknown> = {}, graine = 7): TableLocale {
  return distribuer({ ...tableVide(), noms: NOMS.slice(0, n), options: optionsLocales(options) }, graine);
}

const partieDe = (t: TableLocale): GameState => t.partie!;
const siege = (t: TableLocale, role: RoleId): number => partieDe(t).players.findIndex((p) => p.role === role);

/** Chacun lit sa carte ; la nuit tombe. */
function lireLesCartes(t: TableLocale): TableLocale {
  while (t.etape?.k === 'cartes') t = continuer(t);
  return t;
}

/** Un choix plausible pour le rôle appelé, pris au hasard de `n`. */
function repondre(t: TableLocale, n: number): Reponse | null {
  if (t.etape?.k !== 'appel') throw new Error('pas un appel');
  const { role } = t.etape;
  const partie = partieDe(t);
  if (estFantome(partie, role) || n % 9 === 0) return null;
  const cibles = partie.players.filter((p) => p.alive && refus(partie, role, p.seat) === null).map((p) => p.seat);
  const cible = cibles[n % cibles.length]!;
  switch (role) {
    case 'cupidon':
      return { role, a: cible, b: cibles[(n + 1) % cibles.length]! };
    case 'loup':
    case 'salvateur':
    case 'voyante':
      return { role, cible };
    case 'sorciere':
      return { role, sauver: partie.potions.vie && partie.phase.kind === 'nuit' && partie.night.victim !== null && n % 3 === 0, tuer: partie.potions.mort && n % 4 === 1 ? cible : null };
  }
}

/** Joue une partie entière en suivant les écrans, et rend chaque étape traversée. */
function jouer(t: TableLocale, graine: number): { fin: TableLocale; vues: TableLocale[] } {
  const vues: TableLocale[] = [t];
  let n = graine;
  for (let i = 0; i < 4000 && t.etape?.k !== 'fin'; i += 1) {
    n = (n * 31 + 17) % 9973;
    const partie = partieDe(t);
    const vivants = partie.players.filter((p) => p.alive).map((p) => p.seat);
    const un = vivants[n % vivants.length]!;
    switch (t.etape?.k) {
      case 'appel':
        t = clore(t, repondre(t, n));
        break;
      case 'election':
        t = elire(t, un);
        break;
      case 'tir':
        t = tirer(t, n % 5 === 0 ? null : un);
        break;
      case 'succession':
        t = succeder(t, un);
        break;
      case 'vote': {
        const qui = votants(partie);
        const rang = t.etape.voix.length;
        if (rang >= qui.length) t = depouiller(t);
        else t = releverVoix(t, un === qui[rang] ? null : un);
        break;
      }
      default:
        t = continuer(t, (n % 100) / 100);
    }
    if (t.etape?.k === 'vision') t = continuer(t);
    // Ranger puis reprendre à chaque pas ne change rien.
    t = JSON.parse(JSON.stringify(t)) as TableLocale;
    vues.push(t);
  }
  return { fin: t, vues };
}

describe('préparer la table à un seul téléphone', () => {
  it('dit combien de prénoms manquent, les doublons, et le trop-plein', () => {
    expect(manqueDesNoms(['Léa', ' ', 'Tom'])).toBe('Il manque 4 prénoms : on joue à six au moins.');
    expect(manqueDesNoms(NOMS.slice(0, 5))).toMatch(/Il manque un prénom/);
    expect(manqueDesNoms([...NOMS.slice(0, 6), 'léa'])).toMatch(/Deux joueurs s’appellent léa/);
    expect(manqueDesNoms([...NOMS, 'Gus'])).toMatch(/retirez-en 1/);
    expect(manqueDesNoms(NOMS.slice(0, 6))).toBeNull();
  });

  it('ne garde que les rôles de base', () => {
    const options = optionsLocales({ auto: false, loups: 2, roles: ['voyante', 'loupBlanc', 'renard', 'chasseur'] });
    expect(options.roles).toEqual(['voyante', 'chasseur']);
    expect(options).toMatchObject({ chat: false, abandon: false, revelerRoles: true });
  });

  it('distribue la même composition que la table en ligne', () => {
    const t = table(11);
    const cartes = partieDe(t).players.map((p) => p.role).sort();
    expect(cartes).toEqual([...compositionFor(11, optionsLocales())].sort());
    expect(t.etape).toEqual({ k: 'cartes', siege: 0 });
  });
});

describe('la nuit, menée par le téléphone', () => {
  it('appelle Cupidon, le Salvateur, la Voyante, la meute, la Sorcière — Cupidon la première nuit seulement', () => {
    const t = lireLesCartes(table(12));
    expect(t.etape).toEqual({ k: 'endormir', ensuite: 'cupidon' });
    expect(appelsDeLaNuit(partieDe(t))).toEqual(['cupidon', 'salvateur', 'voyante', 'loup', 'sorciere']);
    expect(appelsDeLaNuit({ ...partieDe(t), day: 2 })).toEqual(['salvateur', 'voyante', 'loup', 'sorciere']);
  });

  it('après Cupidon, le téléphone fait le tour, puis la nuit reprend', () => {
    let t = continuer(lireLesCartes(table(12)));
    const a = siege(t, 'voyante');
    const b = siege(t, 'chasseur');
    t = clore(t, { role: 'cupidon', a, b });
    expect(t.etape).toMatchObject({ k: 'rendormir', role: 'cupidon' });
    t = continuer(t);
    expect(t.etape).toEqual({ k: 'lies', siege: 0 });
    expect(partieDe(t).night.lovers).toEqual([a, b].sort((x, y) => x - y));
    for (let i = 0; i < 12; i += 1) t = continuer(t);
    expect(t.etape).toEqual({ k: 'endormir', ensuite: 'salvateur' });
  });

  it('un rôle mort est appelé quand même, un temps imprévisible, et l’étape ne dit rien de lui', () => {
    let t = lireLesCartes(table(8));
    const voyante = siege(t, 'voyante');
    const partie = structuredClone(partieDe(t));
    partie.players[voyante]!.alive = false;
    t = { ...t, partie };
    const court = continuer(t, 0).etape;
    const long = continuer(t, 1).etape;
    expect(court).toEqual({ k: 'appel', role: 'voyante', fantomeMs: 12_000 });
    expect(long).toEqual({ k: 'appel', role: 'voyante', fantomeMs: 32_000 });
    expect(clore({ ...t, etape: court }, null).etape).toEqual({ k: 'rendormir', role: 'voyante', ensuite: 'loup' });
  });

  it('le sondage est joué avant d’être montré : recharger ne rend pas un second essai', () => {
    let t = continuer(lireLesCartes(table(8)));
    const loup = siege(t, 'loup');
    const voyante = siege(t, 'voyante');
    expect(refus(partieDe(t), 'voyante', voyante)).toMatch(/C’est vous/);
    t = clore(t, { role: 'voyante', cible: loup });
    expect(t.etape).toEqual({ k: 'vision', cible: loup, ensuite: 'loup' });
    expect(clore(t, { role: 'voyante', cible: 0 })).toBe(t);
    t = continuer(t);
    expect(t.etape).toEqual({ k: 'rendormir', role: 'voyante', ensuite: 'loup' });
  });

  it('le choix de la meute vaut pour chaque loup, et la Sorcière apprend la victime', () => {
    let t = continuer(lireLesCartes(table(8)));
    t = continuer(clore(t, null));
    expect(t.etape).toMatchObject({ k: 'appel', role: 'loup' });
    const proie = siege(t, 'villageois');
    const loups = siegesAppeles(partieDe(t), 'loup');
    expect(loups).toHaveLength(2);
    expect(refus(partieDe(t), 'loup', loups[0]!)).toMatch(/ne se mangent pas/);
    t = clore(t, { role: 'loup', cible: proie });
    // La Voyante est restée muette : l'étape s'est close sans elle.
    expect(partieDe(t).phase).toMatchObject({ kind: 'nuit', step: 'sorciere' });
    expect(partieDe(t).night.victim).toBe(proie);
    t = clore(continuer(t), { role: 'sorciere', sauver: true, tuer: null });
    t = continuer(t);
    expect(t.etape).toEqual({ k: 'aube' });
    t = continuer(t);
    expect(t.etape).toEqual({ k: 'annonce', evenements: [{ type: 'aube-paisible' }] });
    expect(continuer(t).etape).toEqual({ k: 'election' });
  });

  it('sans Sorcière dans la composition, l’aube suit la meute', () => {
    let t = continuer(lireLesCartes(table(6, { auto: false, loups: 1, roles: [] })));
    expect(t.etape).toMatchObject({ k: 'appel', role: 'loup' });
    const proie = siege(t, 'villageois');
    t = continuer(continuer(clore(t, { role: 'loup', cible: proie })));
    expect(t.etape).toMatchObject({ k: 'annonce', evenements: [{ type: 'morts', deaths: [{ seat: proie, role: 'villageois' }] }] });
  });
});

describe('le jour, à main levée', () => {
  function auVote(): TableLocale {
    let t = continuer(lireLesCartes(table(8)));
    for (let i = 0; i < 3; i += 1) t = continuer(clore(t, null));
    t = continuer(continuer(t));
    t = elire(t, 0);
    expect(t.etape).toMatchObject({ k: 'annonce', evenements: [{ type: 'capitaine', seat: 0 }] });
    t = continuer(t);
    expect(t.etape).toEqual({ k: 'debat', resteS: 240 });
    return continuer(t);
  }

  it('relève les voix une à une, se corrige, et compte double le capitaine', () => {
    let t = auVote();
    t = releverVoix(t, 5);
    t = releverVoix(t, 3);
    expect(t.etape).toEqual({ k: 'vote', voix: [5, 3] });
    t = releverVoix(reprendreVoix(t), 5);
    expect(compter(partieDe(t), [5, 5])).toEqual(new Map([[5, 3]]));
    for (let i = 2; i < 8; i += 1) t = releverVoix(t, null);
    expect(releverVoix(t, 1)).toBe(t);
    t = depouiller(t);
    expect(t.etape).toMatchObject({ k: 'annonce' });
    const vote = t.etape?.k === 'annonce' ? t.etape.evenements.find((e) => e.type === 'vote') : undefined;
    expect(vote).toMatchObject({ executed: 5, tally: { 5: 3 } });
  });
});

describe('des parties entières', () => {
  it('se finissent toujours, à toutes les tailles, avec un vainqueur et un récit', () => {
    for (let n = 6; n <= 18; n += 1) {
      for (let graine = 1; graine <= 12; graine += 1) {
        const { fin } = jouer(table(n, {}, graine * 101 + n), graine);
        expect(fin.etape, `${String(n)} joueurs, graine ${String(graine)}`).toEqual({ k: 'fin' });
        expect(partieDe(fin).over).toBe(true);
        expect(partieDe(fin).winner).not.toBeNull();
        expect(ranger(fin)).toMatchObject({ partie: null, etape: null, noms: NOMS.slice(0, n) });
      }
    }
  });

  it('chaque nuit appelle les mêmes rôles, que leurs porteurs vivent ou non', () => {
    const { vues } = jouer(table(12, {}, 303), 5);
    const parNuit = new Map<number, string[]>();
    for (const vue of vues) {
      if (vue.etape?.k !== 'rendormir') continue;
      // La nuit se lit au moment de l'appel : l'aube n'a pas encore changé de jour.
      const jour = partieDe(vue).day;
      parNuit.set(jour, [...(parNuit.get(jour) ?? []), vue.etape.role]);
    }
    expect(parNuit.size).toBeGreaterThan(1);
    for (const [jour, roles] of parNuit) {
      expect(roles).toEqual([...(jour === 1 ? ['cupidon'] : []), 'salvateur', 'voyante', 'loup', 'sorciere']);
    }
  });
});
