/**
 * La nuit à un seul téléphone. D'abord il passe de main en main (les cartes,
 * puis la flèche de Cupidon) ; ensuite il reste au milieu de la table et
 * appelle les rôles, un par un. Qui a les yeux fermés n'a que ses oreilles :
 * trois signaux suffisent, tous dits avant la première nuit. Des coups frappés
 * (leur nombre est écrit sur la carte) ou le cri de la meute ouvrent les yeux
 * d'un rôle ; une cloche ouvre ceux de tout le monde. Refermer les yeux, on le
 * lit à l'écran, puisqu'on les a ouverts ; deux notes douces le confirment.
 *
 * Ce qui se voit sans geste est vrai pour toute la table : quel rôle est
 * appelé, jamais qui répond. Un rôle mort est appelé de la même façon, son
 * tour dure un temps imprévisible, et l'écran est le même.
 */

import { lireVolume } from '@tombp/arcade';
import { useEffect, useMemo, useState } from 'react';

import { cartePublique, type RoleId } from '@garoutom/engine';

import { AppuiLong, Bouton } from '../components/caprices/index.js';
import { CarteRole } from '../components/habit/CarteRole.js';
import { SymboleRole } from '../components/habit/Symbole.js';
import { atelier } from '../lib/atelier.js';
import { accord, capitale } from '../lib/francais.js';
import { useNoms, useVoix } from '../lib/partie.js';
import { vibrer } from '../lib/vibrer.js';
import type { Voix } from '../skins/registre.js';
import { BoutonLever, BoutonPasser, CarteALever, Ecran, Grille, reveiller, useAttente, useDire, useTable } from './commun.js';
import { useLocal } from './magasin.js';
import { dire, dureePhrase, phraseDAppel, programmer } from './meneur.js';
import { PHRASE_MS, REFERME_MS, rythmeDAppel, tempsDeRefermer, tempsDeSeCoucher, TOMBEE_MS } from './rythme.js';
import { APPEL_MIN_MS, appelsDeLaNuit, clore, continuer, COUPS, estFantome, refus, type Etape, type Reponse, type RoleAppele } from './table.js';

type De<K extends Etape['k']> = Extract<Etape, { k: K }>;

/** La carte sondée ne reste pas à découvert. */
const VISION_MS = 10_000;

const avancer = (): void => {
  const { table, poser } = useLocal.getState();
  if (table !== null) poser(continuer(table, Math.random()));
};

/** « La Voyante » ; la meute s'appelle par son camp. */
export function nomAppel(role: RoleAppele, voix: Voix): string {
  return capitale(role === 'loup' ? voix.nomCamp('loups') : voix.nomRole(role));
}

/** « La Voyante ouvre les yeux. » */
function phraseAppel(role: RoleAppele, voix: Voix, verbe: 'ouvrir' | 'refermer'): string {
  const nom = nomAppel(role, voix);
  return verbe === 'ouvrir'
    ? `${nom} ${accord(nom, 'ouvre', 'ouvrent')} les yeux.`
    : `${nom} ${accord(nom, 'referme', 'referment')} les yeux.`;
}

/** Le signal de la meute, dans les mots de l'univers. Celui des pirates serait une cloche : elle réveille déjà tout le monde. */
const SIGNAL_MEUTE: Record<string, string> = {
  shiganshina: 'au cri du Titan',
  giletsjaunes: 'à la sirène',
  farwest: 'au galop',
  pirates: 'au roulement',
  openspace: 'au bip du badge',
};
const auSignalDeLaMeute = (skin: string): string => SIGNAL_MEUTE[skin] ?? 'au hurlement';

export function sonnerLaMeute(skin: string): void {
  if (skin === 'pirates') atelier.roulement();
  else atelier.hurlement(skin);
}

/** Le signal, dit sur la carte : à quoi ce rôle se réveille. */
export function signalDuRole(role: RoleId, skin: string): string {
  if (role === 'loup') return `La nuit, ${auSignalDeLaMeute(skin)}, ouvrez les yeux : le reste de la meute les ouvrira aussi.`;
  if (role === 'cupidon') return 'La première nuit, à un coup frappé, ouvrez les yeux.';
  if (role === 'voyante' || role === 'salvateur' || role === 'sorciere') {
    return `La nuit, à ${String(COUPS[role])} coups frappés, ouvrez les yeux.`;
  }
  return 'La nuit, gardez les yeux fermés jusqu’au matin.';
}

function signaler(role: RoleAppele, skin: string): void {
  const coups = COUPS[role];
  if (coups === 0) {
    sonnerLaMeute(skin);
    vibrer([500, 150, 500]);
  } else {
    atelier.frapper(coups);
    vibrer(Array.from({ length: coups * 2 - 1 }, (_, i) => (i % 2 === 0 ? 180 : 370)));
  }
}

/* ------------------------------------------------------------------ */
/* De main en main                                                     */
/* ------------------------------------------------------------------ */

/** « Léa, voici votre carte » : la carte se lève sous le pouce, puis le téléphone passe. */
export function LireSaCarte({ siege, suite, onSuite }: { siege: number; suite: string; onSuite: () => void }) {
  const { partie, options } = useTable();
  const noms = useNoms();
  const voix = useVoix();
  const secret = useLocal((etat) => etat.secret);
  const [lue, setLue] = useState(false);
  const joueur = partie.players[siege];
  const role = joueur === undefined ? null : cartePublique(joueur.role);
  const lie = partie.lovers?.includes(siege) === true ? partie.lovers.find((autre) => autre !== siege) : undefined;
  if (role === null) return null;
  return (
    <Ecran
      nom="carte"
      titre={noms(siege)}
      sous={
        secret ? (
          <p className="m-0" data-secret="">
            {voix.descriptionRole(role)} <strong>{signalDuRole(role, options.skin)}</strong>
            {lie !== undefined && <> Votre destin est lié à celui de {noms(lie)}.</>}
          </p>
        ) : (
          <p className="m-0">
            {lue
              ? 'Votre carte est cachée. Vous pouvez la revoir, ou passer le téléphone.'
              : `Passez le téléphone à ${noms(siege)}. Gardez le doigt sur la carte pour la voir ; relâchez, elle se cache.`}
          </p>
        )
      }
      barre={
        // La barre ne bouge pas tant que le doigt est posé.
        lue && !secret ? (
          <>
            <BoutonLever libelle="Revoir ma carte" court="Revoir" onLue={() => undefined} />
            <BoutonPasser onPasser={onSuite}>{suite}</BoutonPasser>
          </>
        ) : (
          <BoutonLever libelle="Gardez le doigt pour voir" onLue={() => setLue(true)} />
        )
      }
    >
      <CarteALever role={role} onLue={() => setLue(true)} />
    </Ecran>
  );
}

export function LesCartes({ etape }: { etape: De<'cartes'> }) {
  const { partie } = useTable();
  const noms = useNoms();
  const suivant = etape.siege + 1;
  useDire(etape.siege === 0 ? 'cartes' : null);
  return (
    <LireSaCarte
      key={etape.siege}
      siege={etape.siege}
      suite={suivant < partie.players.length ? `Passer à ${noms(suivant)}` : 'Tout le monde a sa carte'}
      onSuite={avancer}
    />
  );
}

/** Cupidon a tiré : chacun lit s'il est lié — la même carte, le même geste pour tous. */
export function LesLies({ etape }: { etape: De<'lies'> }) {
  const { partie } = useTable();
  // Les yeux sont encore fermés quand le premier doit lire : la cloche.
  const premier = etape.siege === 0;
  useDire(premier ? 'serment' : null, { retardMs: 1_600 });
  useEffect(() => {
    if (premier) reveiller();
  }, [premier]);
  return <Lien key={etape.siege} siege={etape.siege} dernier={etape.siege + 1 >= partie.players.length} />;
}

function Lien({ siege, dernier }: { siege: number; dernier: boolean }) {
  const { partie } = useTable();
  const noms = useNoms();
  const voix = useVoix();
  const secret = useLocal((etat) => etat.secret);
  const [lue, setLue] = useState(false);
  const couple = partie.night.lovers;
  const autre = couple?.includes(siege) === true ? couple.find((s) => s !== siege) : undefined;
  return (
    <Ecran
      nom="lien"
      titre={noms(siege)}
      sous={
        <p className="m-0">
          {lue && !secret
            ? 'C’est lu. Passez le téléphone.'
            : `Ouvrez tous les yeux. ${capitale(voix.nomRole('cupidon'))} a joué : le téléphone passe à ${noms(siege)}. Gardez le doigt sur la carte.`}
        </p>
      }
      barre={
        lue && !secret ? (
          <>
            <BoutonLever libelle="Revoir" onLue={() => undefined} />
            <BoutonPasser onPasser={avancer}>{dernier ? 'Tout le monde a lu' : `Passer à ${noms(siege + 1)}`}</BoutonPasser>
          </>
        ) : (
          <BoutonLever libelle="Gardez le doigt pour voir" onLue={() => setLue(true)} />
        )
      }
    >
      <CarteALever
        role={null}
        onLue={() => setLue(true)}
        face={
          autre === undefined ? (
            <p>Personne n’est lié à vous.</p>
          ) : (
            <p>
              Votre destin est lié à celui de <strong>{noms(autre)}</strong>. Si l’un meurt, l’autre aussi.
            </p>
          )
        }
      />
    </Ecran>
  );
}

/* ------------------------------------------------------------------ */
/* Au milieu de la table                                               */
/* ------------------------------------------------------------------ */

/** Tout le monde ferme les yeux ; le dernier à le faire touche le bouton. */
export function Endormir({ etape, enPause }: { etape: De<'endormir'>; enPause: boolean }) {
  const { partie, options } = useTable();
  // Après la flèche de Cupidon, la nuit reprend où elle en était.
  const reprise = etape.ensuite !== appelsDeLaNuit(partie)[0];
  const [couche, setCouche] = useState(false);
  const phrase = reprise ? 'nuit-reprend' : 'nuit-tombe';
  const reste = useAttente(
    tempsDeSeCoucher(dureePhrase(options.skin, phrase)),
    couche ? 'couche' : 'debout',
    enPause || !couche,
    avancer,
  );
  // Un menu ouvert : les yeux aussi. On redemande si tout le monde est prêt.
  useEffect(() => {
    if (enPause) setCouche(false);
  }, [enPause]);
  return (
    <Ecran
      nom="endormir"
      centre
      titre={couche ? 'Fermez les yeux' : reprise ? 'La nuit reprend' : 'La nuit tombe'}
      sous={
        couche ? (
          <p className="local-geant" aria-hidden="true">
            {reste}
          </p>
        ) : (
          <>
            <p className="m-0">Posez le téléphone au milieu de la table et montez le son.</p>
            <ul className="local-signaux">
              <li>
                <strong>Votre signal</strong> : ouvrez les yeux et jouez, sans un mot.
              </li>
              <li>
                <strong>La cloche</strong> : tout le monde ouvre les yeux.
              </li>
            </ul>
            {lireVolume() <= 0 && (
              <p className="local-raison" role="alert">
                Le son est coupé : personne n’entendra son signal.
              </p>
            )}
          </>
        )
      }
      barre={
        <Bouton
          variante="primaire"
          disabled={couche}
          onClick={() => {
            setCouche(true);
            atelier.berceuse();
            programmer('phrase', TOMBEE_MS, () => dire(options.skin, phrase));
          }}
        >
          {couche ? 'La nuit commence…' : 'Tout le monde est prêt'}
        </Bouton>
      }
    />
  );
}

/** Avant cette heure, l'appel en cours ne se referme pas à l'oreille. Rien à ranger : une reprise repart de zéro. */
let finAuPlusTot = 0;

/** Le rôle referme les yeux ; l'appel suivant attend un peu. */
export function Rendormir({ etape, enPause }: { etape: De<'rendormir'>; enPause: boolean }) {
  const { options } = useTable();
  const voix = useVoix();
  const { role } = etape;
  // Qui a joué vite attend en silence : à l'oreille, un appel dure toujours
  // assez pour que rien ne dise si quelqu'un a répondu.
  const [silence] = useState(() => Math.max(0, finAuPlusTot - Date.now()));
  useEffect(() => {
    if (enPause) return;
    programmer('berceuse', silence, () => {
      atelier.berceuse();
      programmer('phrase', REFERME_MS, () => dire(options.skin, phraseDAppel(role, 'referme')));
    });
  }, [enPause, silence, role, options.skin]);
  useAttente(silence + tempsDeRefermer(dureePhrase(options.skin, phraseDAppel(role, 'referme'))), role, enPause, avancer);
  return (
    <Ecran
      nom="rendormir"
      centre
      titre={phraseAppel(etape.role, voix, 'refermer')}
      sous={<p className="m-0">La nuit continue.</p>}
      barre={
        <Bouton variante="primaire" disabled>
          Gardez les yeux fermés
        </Bouton>
      }
    />
  );
}

/** Un rôle est appelé. L'écran ne s'ouvre que d'un doigt gardé ; il se referme de lui-même. */
export function Appel({ etape, enPause }: { etape: De<'appel'>; enPause: boolean }) {
  const { partie, options } = useTable();
  const voix = useVoix();
  const secret = useLocal((etat) => etat.secret);
  const { role, fantomeMs } = etape;
  const ouvert = secret && !enPause;
  const fermer = (reponse: Reponse | null): void => {
    const { table, poser } = useLocal.getState();
    // Ce que la Voyante vient de voir reste sous ses yeux ; tout le reste se referme.
    if (table !== null) poser(clore(table, reponse), reponse?.role === 'voyante');
  };

  // Fixé au début de l'appel ; revu après un menu, où la voix a pu changer.
  const rythme = useMemo(
    () => rythmeDAppel(enPause ? 0 : dureePhrase(options.skin, phraseDAppel(role, 'ouvre'))),
    [enPause, role, options.skin],
  );

  // Le signal, la phrase, le signal encore : la même suite pour un vivant, un
  // muet et un mort. Elle ne regarde ni si l'écran s'ouvre, ni quand on joue.
  useEffect(() => {
    if (enPause) return;
    finAuPlusTot = Date.now() + rythme.minMs;
    programmer('signal', 0, () => signaler(role, options.skin));
    programmer('phrase', PHRASE_MS, () => dire(options.skin, phraseDAppel(role, 'ouvre')));
    programmer('rappel', rythme.rappelMs, () => signaler(role, options.skin));
  }, [enPause, role, options.skin, rythme]);

  // Le temps d'un rôle vivant repart quand il ouvre ; celui d'un absent court tout droit.
  const reste = useAttente(
    // Une voix lente allonge le tour d'un absent autant que celui d'un vivant pressé.
    (fantomeMs ?? options.tempsNuit * 1_000) + rythme.minMs - APPEL_MIN_MS,
    fantomeMs === null && ouvert ? 'ouvert' : 'ferme',
    enPause,
    () => fermer(null),
  );

  if (ouvert) {
    return estFantome(partie, role) ? (
      <Ecran
        nom="appel-vide"
        centre
        titre="Ce rôle ne joue plus"
        sous={<p className="m-0">Ne dites rien : la nuit continue toute seule.</p>}
        barre={
          <Bouton variante="primaire" onClick={() => useLocal.getState().cacher()}>
            Refermer
          </Bouton>
        }
      />
    ) : (
      <Jouer role={role} reste={reste} onJouer={fermer} />
    );
  }

  const coups = COUPS[role];
  return (
    <Ecran
      nom="appel"
      centre
      titre={phraseAppel(role, voix, 'ouvrir')}
      sous={
        <>
          <span className="local-symbole" aria-hidden="true">
            <SymboleRole role={role} taille={128} decoratif />
          </span>
          <p className="m-0">
            {coups === 0 ? capitale(auSignalDeLaMeute(options.skin)) : `À ${String(coups)} coup${coups > 1 ? 's' : ''}`}. Les autres gardent les yeux fermés.
          </p>
        </>
      }
      barre={
        <AppuiLong
          libelle="C’est à moi : gardez le doigt"
          muet
          onDebut={() => useLocal.getState().montrer()}
          onFin={() => undefined}
        />
      }
    />
  );
}

/** La carte que la Voyante vient de sonder. Fermée, un doigt gardé la rouvre. */
export function Vision({ etape, enPause }: { etape: De<'vision'>; enPause: boolean }) {
  const { partie } = useTable();
  const noms = useNoms();
  const voix = useVoix();
  const secret = useLocal((etat) => etat.secret);
  const ouvert = secret && !enPause;
  useAttente(VISION_MS, ouvert ? 'ouvert' : 'ferme', enPause, avancer);
  const role = cartePublique(partie.players[etape.cible]?.role ?? 'villageois');
  const refermer = (
    <Bouton variante="primaire" onClick={avancer}>
      C’est vu, je referme
    </Bouton>
  );
  if (!ouvert) {
    return (
      <Ecran
        nom="vision-fermee"
        centre
        titre={phraseAppel('voyante', voix, 'ouvrir')}
        sous={<p className="m-0">La réponse attend sous le doigt.</p>}
        barre={
          <>
            <AppuiLong
              libelle="Revoir : gardez le doigt"
              muet
              onDebut={() => useLocal.getState().montrer()}
              onFin={() => undefined}
            />
            {refermer}
          </>
        }
      />
    );
  }
  return (
    <Ecran
      nom="vision"
      titre={
        <span data-secret="">
          {noms(etape.cible)}{'\u00a0'}: {voix.nomRole(role)}
        </span>
      }
      barre={refermer}
    >
      <div className="local-carte" data-levee="">
        <CarteRole role={role} retournee taille="moyenne" tirage="cuivre" avecDescription={false} pleineLargeur />
      </div>
    </Ecran>
  );
}

/* ------------------------------------------------------------------ */
/* Le choix, les yeux ouverts                                          */
/* ------------------------------------------------------------------ */

function Jouer({ role, reste, onJouer }: { role: RoleAppele; reste: number; onJouer: (reponse: Reponse | null) => void }) {
  if (role === 'sorciere') return <JouerSorciere reste={reste} onJouer={onJouer} />;
  if (role === 'cupidon') return <JouerCupidon reste={reste} onJouer={onJouer} />;
  return <JouerCible role={role} reste={reste} onJouer={onJouer} />;
}

const QUESTIONS: Record<'salvateur' | 'voyante' | 'loup', { titre: string; bouton: (nom: string) => string; vide: string }> = {
  salvateur: { titre: 'Qui protégez-vous ?', bouton: (nom) => `Protéger ${nom}`, vide: 'Touchez un nom' },
  voyante: { titre: 'Quelle carte regardez-vous ?', bouton: (nom) => `Voir la carte de ${nom}`, vide: 'Touchez un nom' },
  loup: { titre: 'Qui dévorez-vous ?', bouton: (nom) => `Dévorer ${nom}`, vide: 'Touchez un nom' },
};

function Reste({ secondes }: { secondes: number }) {
  return (
    <p className="m-0" data-urgent={secondes <= 10 ? '' : undefined}>
      Encore {secondes}&nbsp;s
    </p>
  );
}

function JouerCible({
  role,
  reste,
  onJouer,
}: {
  role: 'salvateur' | 'voyante' | 'loup';
  reste: number;
  onJouer: (reponse: Reponse | null) => void;
}) {
  const { partie } = useTable();
  const noms = useNoms();
  const voix = useVoix();
  const [cible, setCible] = useState<number | null>(null);
  const question = QUESTIONS[role];
  const connues = new Map(role === 'voyante' ? partie.inspections.map((vue) => [vue.target, vue.role] as const) : []);
  return (
    <Ecran
      nom={`jouer-${role}`}
      titre={question.titre}
      sous={<Reste secondes={reste} />}
      barre={
        <>
          {role === 'loup' && (
            <Bouton variante="secondaire" onClick={() => onJouer({ role, cible: null })}>
              Personne
            </Bouton>
          )}
          <Bouton
            variante="primaire"
            disabled={cible === null}
            onClick={() => {
              if (cible !== null) onJouer({ role, cible });
            }}
          >
            {cible === null ? question.vide : question.bouton(noms(cible))}
          </Bouton>
        </>
      }
    >
      <Grille
        label={question.titre}
        choisis={cible === null ? [] : [cible]}
        refus={(siege) => refus(partie, role, siege)}
        note={(siege) => {
          const vu = connues.get(siege);
          return vu === undefined ? null : voix.nomRole(cartePublique(vu));
        }}
        onChoisir={setCible}
      />
    </Ecran>
  );
}

function JouerCupidon({ reste, onJouer }: { reste: number; onJouer: (reponse: Reponse | null) => void }) {
  const noms = useNoms();
  const [couple, setCouple] = useState<number[]>([]);
  const [a, b] = couple;
  return (
    <Ecran
      nom="jouer-cupidon"
      titre="Quels deux destins liez-vous ?"
      sous={<Reste secondes={reste} />}
      barre={
        <Bouton
          variante="primaire"
          disabled={a === undefined || b === undefined}
          onClick={() => {
            if (a !== undefined && b !== undefined) onJouer({ role: 'cupidon', a, b });
          }}
        >
          {a === undefined ? 'Touchez deux noms' : b === undefined ? `${noms(a)} et…` : `Lier ${noms(a)} et ${noms(b)}`}
        </Bouton>
      }
    >
      <Grille
        label="Les deux amoureux, vous compris"
        choisis={couple}
        onChoisir={(siege) =>
          setCouple((avant) => (avant.includes(siege) ? avant.filter((s) => s !== siege) : [...avant.slice(-1), siege]))
        }
      />
    </Ecran>
  );
}

function JouerSorciere({ reste, onJouer }: { reste: number; onJouer: (reponse: Reponse | null) => void }) {
  const { partie, options } = useTable();
  const noms = useNoms();
  const [sauver, setSauver] = useState(false);
  const [tuer, setTuer] = useState<number | null>(null);
  const { victim } = partie.night;
  const { vie, mort } = partie.potions;
  const soi = victim !== null && partie.players[victim]?.role === 'sorciere';
  const peutSauver = victim !== null && vie && (options.sorciereSeSauve || !soi);
  const gestes = [sauver && victim !== null ? `sauver ${noms(victim)}` : null, tuer !== null ? `tuer ${noms(tuer)}` : null].filter(
    (geste) => geste !== null,
  );
  return (
    <Ecran
      nom="jouer-sorciere"
      titre={
        <span data-secret="">{victim === null ? 'La meute n’a pris personne' : `La meute a pris ${noms(victim)}`}</span>
      }
      sous={
        <>
          {victim !== null && (
            <Bouton
              variante="secondaire"
              className="local-potion"
              aria-pressed={sauver}
              disabled={!peutSauver}
              onClick={() => setSauver(!sauver)}
            >
              {!vie
                ? 'Potion de vie : déjà servie'
                : !peutSauver
                  ? 'Potion de vie : pas pour vous'
                  : sauver
                    ? `${noms(victim)} vivra`
                    : `Sauver ${noms(victim)}`}
            </Bouton>
          )}
          <p className="m-0">
            {mort ? 'Potion de mort : touchez un nom, ou personne.' : 'Potion de mort : déjà servie.'} Encore {reste}&nbsp;s
          </p>
        </>
      }
      barre={
        <Bouton variante="primaire" onClick={() => onJouer({ role: 'sorciere', sauver, tuer })}>
          {gestes.length === 0 ? 'Ne rien faire' : capitale(gestes.join(' et '))}
        </Bouton>
      }
    >
      {mort && (
        <Grille
          label="La potion de mort"
          choisis={tuer === null ? [] : [tuer]}
          onChoisir={(siege) => setTuer((avant) => (avant === siege ? null : siege))}
        />
      )}
    </Ecran>
  );
}
