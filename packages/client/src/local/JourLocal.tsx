/**
 * Le jour à un seul téléphone : tout est public. Il annonce la nuit, tient le
 * temps du débat, relève les voix données à main levée, et raconte la fin.
 */

import { useEffect, useRef, useState } from 'react';

import { viewFor, type GameEvent } from '@garoutom/engine';

import { Bouton } from '../components/caprices/index.js';
import { CarteRole } from '../components/habit/CarteRole.js';
import { chiffreDe } from '../components/partie/Fin.js';
import { Distribution } from '../components/partie/fin/Distribution.js';
import { NuitRacontee } from '../components/partie/fin/NuitRacontee.js';
import { Verdict } from '../components/partie/fin/PlancheVerdict.js';
import { verdictDuSiege } from '../components/partie/fin/verdict.js';
import { raconter } from '../components/partie/Narrateur.js';
import { atelier } from '../lib/atelier.js';
import { formatDuree, useNoms, useSkinId, useVoix } from '../lib/partie.js';
import { vibrer } from '../lib/vibrer.js';
import { peauDuSkin } from '../skins/registre.js';
import { distribuerLaTable, Ecran, Grille, reveiller, useDire, useTable } from './commun.js';
import { useLocal } from './magasin.js';
import { phraseDAnnonce, phraseDeFin } from './meneur.js';
import {
  compter,
  continuer,
  depouiller,
  elire,
  ranger,
  releverVoix,
  reprendreVoix,
  succeder,
  tirer,
  votants,
  type Etape,
  type TableLocale,
} from './table.js';

type De<K extends Etape['k']> = Extract<Etape, { k: K }>;

const passer = (geste: (table: TableLocale) => TableLocale): void => {
  const { table, poser } = useLocal.getState();
  if (table !== null) poser(geste(table));
};
const avancer = (): void => passer((table) => continuer(table));

/** On rouvre les yeux ; la nouvelle attend un geste, le temps que tout le monde regarde. */
export function LAube({ enPause }: { enPause: boolean }) {
  useDire('jour-leve', { enPause, retardMs: 1_600, redire: true });
  // Les yeux sont fermés : c'est la cloche qui réveille, et elle insiste.
  useEffect(() => {
    if (enPause) return;
    reveiller();
    const minuteur = setInterval(reveiller, 8_000);
    return () => clearInterval(minuteur);
  }, [enPause]);
  return (
    <Ecran
      nom="aube"
      centre
      titre="Ouvrez tous les yeux"
      sous={<p className="m-0">Le jour se lève sur le village.</p>}
      barre={
        <Bouton variante="primaire" onClick={avancer}>
          Que s’est-il passé ?
        </Bouton>
      }
    />
  );
}

function sonDe(evenements: readonly GameEvent[]): void {
  if (evenements.some((e) => e.type === 'tir')) atelier.detonation();
  if (evenements.some((e) => e.type === 'morts' && e.deaths.length > 0)) atelier.glas();
  else if (evenements.some((e) => e.type === 'aube-paisible' || e.type === 'grace')) atelier.aube();
}

/** Les nouvelles, à lire à voix haute : une phrase chacune, la carte des morts retournée. */
export function Annonce({ etape }: { etape: De<'annonce'> }) {
  const noms = useNoms();
  const voix = useVoix();
  const peau = peauDuSkin(useSkinId());
  const { evenements } = etape;
  // Le glas d'abord, la phrase ensuite.
  useDire(phraseDAnnonce(evenements), { retardMs: evenements.some((e) => e.type === 'morts') ? 3_000 : 1_400 });
  const sonne = useRef(false);
  useEffect(() => {
    if (sonne.current) return;
    sonne.current = true;
    sonDe(evenements);
  }, [evenements]);
  const morts = evenements.flatMap((e) => (e.type === 'morts' ? e.deaths : []));
  const lignes = evenements.flatMap((event, id) => raconter({ id, event, day: 0 }, voix, peau, noms));
  const vote = lignes.find((ligne) => ligne.depouillement !== undefined && ligne.depouillement.length > 0);
  const titre =
    morts.length > 1
      ? `${String(morts.length)} morts`
      : morts[0] !== undefined
        ? `${noms(morts[0].seat)} n’est plus`
        : evenements.some((e) => e.type === 'capitaine')
          ? 'Le village a choisi'
          : 'Personne n’est mort';
  return (
    <Ecran
      nom="annonce"
      titre={titre}
      barre={
        <Bouton variante="primaire" onClick={avancer}>
          Continuer
        </Bouton>
      }
    >
      <div className="local-annonce" role="status">
        {morts.length > 0 && (
          <ul className="local-morts">
            {morts.map((mort) => (
              <li key={mort.seat}>
                <CarteRole role={mort.role} retournee taille="petite" pleineLargeur />
                <strong>{noms(mort.seat)}</strong>
                {mort.role !== null && <span>{voix.nomRole(mort.role)}</span>}
              </li>
            ))}
          </ul>
        )}
        {lignes.map((ligne) => (
          <p key={ligne.cle} className="local-phrase">
            {ligne.texte}
          </p>
        ))}
        {vote?.depouillement !== undefined && (
          <p className="local-voix">
            {vote.depouillement.map((compte) => `${compte.nom}\u00a0: ${String(compte.voix)}`).join(' · ')}
          </p>
        )}
      </div>
    </Ecran>
  );
}

/** Une question publique : la table regarde, quelqu'un touche. */
function Designer({
  nom,
  titre,
  sous,
  bouton,
  autre,
  onDesigner,
}: {
  nom: string;
  titre: string;
  sous: string;
  bouton: (nom: string) => string;
  autre?: { libelle: string; onClic: () => void };
  onDesigner: (siege: number) => void;
}) {
  const noms = useNoms();
  const [choisi, setChoisi] = useState<number | null>(null);
  return (
    <Ecran
      nom={nom}
      titre={titre}
      sous={<p className="m-0">{sous}</p>}
      barre={
        <>
          {autre !== undefined && (
            <Bouton variante="secondaire" onClick={autre.onClic}>
              {autre.libelle}
            </Bouton>
          )}
          <Bouton
            variante="primaire"
            disabled={choisi === null}
            onClick={() => {
              if (choisi !== null) onDesigner(choisi);
            }}
          >
            {choisi === null ? 'Touchez un nom' : bouton(noms(choisi))}
          </Bouton>
        </>
      }
    >
      <Grille label={titre} choisis={choisi === null ? [] : [choisi]} onChoisir={setChoisi} />
    </Ecran>
  );
}

export function Election() {
  useDire('election');
  const charge = peauDuSkin(useSkinId()).charge;
  return (
    <Designer
      nom="election"
      titre={`Élisez ${charge}`}
      sous="Votez à main levée. Sa voix comptera double au vote du village."
      bouton={(nom) => `Élire ${nom}`}
      onDesigner={(siege) => passer((table) => elire(table, siege))}
    />
  );
}

export function Tir() {
  useDire('tir');
  const { partie } = useTable();
  const noms = useNoms();
  const voix = useVoix();
  const siege = partie.phase.kind === 'chasseur' ? partie.phase.seat : 0;
  return (
    <Designer
      nom="tir"
      titre={`${noms(siege)}, qui emportez-vous ?`}
      sous={`${noms(siege)} était ${voix.nomRole('chasseur')} : une dernière balle, à voix haute.`}
      bouton={(nom) => `Tirer sur ${nom}`}
      autre={{ libelle: 'En l’air', onClic: () => passer((table) => tirer(table, null)) }}
      onDesigner={(cible) => passer((table) => tirer(table, cible))}
    />
  );
}

export function Succession() {
  useDire('succession');
  const { partie } = useTable();
  const noms = useNoms();
  const charge = peauDuSkin(useSkinId()).charge;
  const siege = partie.phase.kind === 'succession' ? partie.phase.seat : 0;
  return (
    <Designer
      nom="succession"
      titre={`${noms(siege)}, qui vous succède ?`}
      sous={`Vous étiez ${charge} : désignez la voix qui comptera double.`}
      bouton={(nom) => `Désigner ${nom}`}
      onDesigner={(cible) => passer((table) => succeder(table, cible))}
    />
  );
}

/** Le débat : l'heure en grand, qu'on arrête et qu'on rallonge. */
export function Debat({ etape, enPause }: { etape: De<'debat'>; enPause: boolean }) {
  const { partie, options } = useTable();
  const noms = useNoms();
  const [reste, setReste] = useState(etape.resteS);
  const [arrete, setArrete] = useState(false);
  const court = !arrete && !enPause && reste > 0;
  // Repris au milieu, le débat ne se rouvre pas ; le temps écoulé, lui, se dit.
  const debut = useRef(etape.resteS === options.tempsJour);
  useDire(reste === 0 ? 'temps-ecoule' : debut.current ? 'debat' : null, { enPause, retardMs: reste === 0 ? 1_400 : 300 });
  useEffect(() => {
    if (!court) return;
    const minuteur = setInterval(() => setReste((s) => Math.max(0, s - 1)), 1_000);
    return () => clearInterval(minuteur);
  }, [court]);
  useEffect(() => {
    if (reste === 0 && etape.resteS !== 0) {
      atelier.aube();
      vibrer([200, 100, 200]);
    } else if (court && reste <= 10) atelier.tic();
    // Rangé toutes les cinq secondes : un rechargement ne rend pas tout le débat.
    if (reste % 5 === 0 && reste !== etape.resteS) passer((table) => ({ ...table, etape: { k: 'debat', resteS: reste } }));
  }, [reste, court, etape.resteS]);
  const morts = partie.players.filter((joueur) => !joueur.alive);
  return (
    <Ecran
      nom="debat"
      centre
      titre={reste === 0 ? 'Le temps est écoulé' : 'Débattez'}
      sous={
        <>
          <p className="local-geant" role="timer">
            {formatDuree(reste)}
          </p>
          <div className="local-temps">
            <Bouton variante="secondaire" disabled={reste === 0} onClick={() => setArrete(!arrete)}>
              {arrete ? 'Reprendre' : 'Pause'}
            </Bouton>
            <Bouton variante="secondaire" onClick={() => setReste(reste + 60)}>
              + 1 minute
            </Bouton>
          </div>
          <p className="m-0">
            {partie.players.length - morts.length} en vie
            {morts.length > 0 && <> · parmi les morts : {morts.map((joueur) => noms(joueur.seat)).join(', ')}</>}
          </p>
        </>
      }
      barre={
        <Bouton variante="primaire" onClick={avancer}>
          Passer au vote
        </Bouton>
      }
    />
  );
}

/** Le vote : tout le monde pointe à la fois, puis on relève les voix une par une. */
export function Vote({ etape, enPause }: { etape: De<'vote'>; enPause: boolean }) {
  const { partie } = useTable();
  const noms = useNoms();
  const qui = votants(partie);
  const rang = etape.voix.length;
  const [compte, setCompte] = useState<number | null>(null);
  const [releve, setReleve] = useState(rang > 0);
  useDire(releve || (compte !== null && compte > 0) ? null : compte === 0 ? 'vote-pointez' : 'vote', {
    enPause,
    retardMs: compte === 0 ? 0 : 300,
  });

  useEffect(() => {
    if (compte === null || compte === 0 || enPause) return;
    atelier.frapper(1);
    const minuteur = setTimeout(() => setCompte(compte - 1), 1_000);
    return () => clearTimeout(minuteur);
  }, [compte, enPause]);
  useEffect(() => {
    if (compte === 0) {
      atelier.vote();
      vibrer(300);
    }
  }, [compte]);

  if (!releve && rang === 0) {
    return (
      <Ecran
        nom="vote-main-levee"
        centre
        titre={compte === null ? 'Le village vote' : compte > 0 ? 'Préparez-vous' : 'Pointez !'}
        sous={
          compte !== null && compte > 0 ? (
            <p className="local-geant">{compte}</p>
          ) : (
            <p className="m-0">
              {compte === null
                ? 'À trois, chacun pointe du doigt qui il condamne. Personne ne se désigne soi\u2011même.'
                : 'Gardez le bras tendu : on relève les voix une par une.'}
            </p>
          )
        }
        barre={
          compte === null ? (
            <>
              <Bouton variante="secondaire" onClick={() => setReleve(true)}>
                C’est fait
              </Bouton>
              <Bouton variante="primaire" onClick={() => setCompte(3)}>
                Compter jusqu’à trois
              </Bouton>
            </>
          ) : (
            <Bouton variante="primaire" disabled={compte > 0} onClick={() => setReleve(true)}>
              Relever les voix
            </Bouton>
          )
        }
      />
    );
  }

  const compteDesVoix = compter(partie, etape.voix);
  const note = (siege: number): string | null => {
    const n = compteDesVoix.get(siege) ?? 0;
    return n === 0 ? null : `${String(n)} voix`;
  };
  const corriger = (
    <Bouton variante="secondaire" disabled={rang === 0} onClick={() => passer(reprendreVoix)}>
      Corriger
    </Bouton>
  );
  const votant = qui[rang];
  if (votant === undefined) {
    return (
      <Ecran
        nom="vote-compte"
        titre="Toutes les voix sont là"
        sous={<p className="m-0">Vérifiez avant de retourner la carte.</p>}
        barre={
          <>
            {corriger}
            <Bouton variante="primaire" onClick={() => passer(depouiller)}>
              Rendre le verdict
            </Bouton>
          </>
        }
      >
        <ol className="local-tally">
          {[...compteDesVoix]
            .sort((a, b) => b[1] - a[1] || a[0] - b[0])
            .map(([siege, n]) => (
              <li key={siege}>
                <span>{noms(siege)}</span>
                <strong>{n}&nbsp;voix</strong>
              </li>
            ))}
          {compteDesVoix.size === 0 && <li>Personne n’est désigné.</li>}
        </ol>
      </Ecran>
    );
  }
  const double = votant === partie.captain;
  return (
    <Ecran
      nom="vote-voix"
      titre={`${noms(votant)} désigne…`}
      sous={
        <p className="m-0">
          Voix {rang + 1} sur {qui.length}
          {double && ' · elle compte double'}
        </p>
      }
      barre={
        <>
          {corriger}
          <Bouton variante="secondaire" onClick={() => passer((table) => releverVoix(table, null))}>
            Personne
          </Bouton>
        </>
      }
    >
      <Grille
        key={rang}
        label={`Qui ${noms(votant)} désigne`}
        choisis={[]}
        refus={(siege) => (siege === votant ? 'On ne se désigne pas soi-même.' : null)}
        note={note}
        onChoisir={(siege) => {
          atelier.vote();
          passer((table) => releverVoix(table, siege));
        }}
      />
    </Ecran>
  );
}

/** La fin : le vainqueur, toutes les cartes retournées, la nuit racontée. */
export function FinLocale() {
  const { partie } = useTable();
  const recit = peauDuSkin(useSkinId()).recit;
  const game = viewFor(partie, null);
  useDire(phraseDeFin(game.winner), { retardMs: 1_000 });
  const sort = verdictDuSiege(game.winner, game.players, null, game.log);
  return (
    <section className="local-ecran" data-ecran="fin" data-testid="fin">
      <div className="local-milieu local-fin">
        <Verdict game={game} sort={sort} chiffre={chiffreDe(game, recit)} actions={null} auBord />
        <Distribution game={game} />
        <NuitRacontee game={game} />
      </div>
      <div role="group" aria-label="Votre action" className="barre-pouce local-barre">
        <div className="local-boutons">
          <Bouton variante="secondaire" onClick={() => passer(ranger)}>
            La table
          </Bouton>
          <Bouton
            variante="primaire"
            onClick={() => {
              const { table } = useLocal.getState();
              if (table !== null) distribuerLaTable(ranger(table));
            }}
          >
            Rejouer
          </Bouton>
        </div>
      </div>
    </section>
  );
}
