/**
 * « Un seul téléphone » : la partie entière sur un appareil, sans réseau.
 *
 * La racine de l'écran tient ce qui vaut partout : la frise, le menu, le
 * retour du téléphone, la pause — et la règle du secret. Une page qui passe
 * derrière, un téléphone qu'on tourne, un menu qu'on ouvre, un retour : le
 * secret se referme, et seul un doigt gardé le rouvre.
 */

import { BoutonSon, lireVolume } from '@tombp/arcade';
import { useEffect, useState } from 'react';

import { Bouton, Frise } from '../components/caprices/index.js';
import { FeuilleBasse } from '../components/partie/fil/FeuilleBasse.js';
import { BoutonReglages } from '../components/Reglages.js';
import { BoutonRegles } from '../components/Regles.js';
import { minuscule } from '../lib/francais.js';
import { useSkinId } from '../lib/partie.js';
import { useRetour } from '../lib/useRetour.js';
import { peauDuSkin, resoudre } from '../skins/registre.js';
import { ChoixMeneur, useNomDuMeneur } from './ChoixMeneur.js';
import { Ecran, Grille, useTable } from './commun.js';
import { Annonce, Debat, Election, FinLocale, LAube, Succession, Tir, Vote } from './JourLocal.js';
import './local.css';
import { heureLocale, useLocal } from './magasin.js';
import { prechargerMeneur, toutTaire, useMeneur } from './meneur.js';
import { Appel, Endormir, LesCartes, LesLies, LireSaCarte, Rendormir, Vision } from './NuitLocale.js';
import { Preparation } from './Preparation.js';
import { ranger, type Etape } from './table.js';

/** Les étapes qui avancent seules : la page passée derrière les met en pause. */
const A_L_HEURE: ReadonlySet<Etape['k']> = new Set(['endormir', 'appel', 'vision', 'rendormir', 'aube', 'debat']);
/** Les yeux sont fermés : le menu fait taire la suite, et l'écran la redonne quand il se referme. */
const LES_YEUX_FERMES: ReadonlySet<Etape['k']> = new Set(['endormir', 'appel', 'vision', 'rendormir', 'aube']);
/** Les étapes de jour où l'on peut redemander sa carte. */
const CARTE_A_REVOIR: ReadonlySet<Etape['k']> = new Set(['annonce', 'election', 'debat', 'vote']);

export function EcranLocal() {
  const table = useLocal((etat) => etat.table);
  const skin = useSkinId();
  const voix = useMeneur((etat) => etat.voix);
  const k = table?.etape?.k;
  // Au chargement, puis à l'entrée de chaque nuit : le son n'est prêt qu'après un premier toucher.
  useEffect(() => {
    if (k === undefined || k === 'cartes' || k === 'endormir') void prechargerMeneur(voix, skin);
  }, [voix, skin, k]);
  const enPartie = table !== null && table.partie !== null && table.etape !== null;

  useEffect(() => {
    const surVisibilite = () => {
      if (document.visibilityState !== 'hidden') return;
      const { table: courante, cacher, interrompre } = useLocal.getState();
      toutTaire();
      const k = courante?.etape?.k;
      if (k !== undefined && A_L_HEURE.has(k)) interrompre();
      else cacher();
    };
    const cacher = () => useLocal.getState().cacher();
    document.addEventListener('visibilitychange', surVisibilite);
    window.addEventListener('pagehide', cacher);
    window.addEventListener('orientationchange', cacher);
    return () => {
      document.removeEventListener('visibilitychange', surVisibilite);
      window.removeEventListener('pagehide', cacher);
      window.removeEventListener('orientationchange', cacher);
      toutTaire();
    };
  }, []);

  return (
    <main className="local" data-testid="local">
      {enPartie ? <EnPartie /> : <Preparation />}
    </main>
  );
}

function EnPartie() {
  const { partie, etape, noms } = useTable();
  const recit = peauDuSkin(useSkinId()).recit;
  const heure = useLocal((etat) => heureLocale(etat.table));
  const interrompue = useLocal((etat) => etat.interrompue);
  const [menu, setMenu] = useState(false);
  // Revoir sa carte : 'qui' demande à qui, un nombre est un siège. Jamais rangé.
  const [relire, setRelire] = useState<'qui' | number | null>(null);
  const k = etape?.k ?? 'fin';
  const enPause = interrompue && k !== 'fin';

  const ouvrirMenu = () => {
    useLocal.getState().cacher();
    if (LES_YEUX_FERMES.has(k)) toutTaire();
    setMenu(true);
  };
  // Après un rechargement, les phrases ne sont prêtes qu'au premier toucher : on
  // les attend un instant, pour que la nuit reparte à leur rythme.
  const reprendre = () => {
    const { relancer } = useLocal.getState();
    const pretes = prechargerMeneur(useMeneur.getState().voix, partie.options.skin);
    if (pretes === null) relancer();
    else void Promise.race([pretes, new Promise((fini) => setTimeout(fini, 800))]).then(relancer);
  };
  const fermerMenu = () => {
    // Un extrait de voix encore en cours couvrirait le signal qui reprend.
    if (LES_YEUX_FERMES.has(k)) toutTaire();
    setMenu(false);
  };
  const finirRelire = () => {
    useLocal.getState().cacher();
    setRelire(null);
  };
  // Le retour du téléphone n'efface jamais la partie : il ouvre le menu.
  useRetour(!menu && relire === null, ouvrirMenu);
  useRetour(!menu && relire !== null, finirRelire);

  const titre =
    k === 'cartes' ? 'Les cartes' : k === 'fin' ? 'La fin' : `${resoudre(heure === 'nuit' ? recit.nuit : recit.jour, { n: String(partie.day) })}`;

  return (
    <>
      <Frise
        titre={titre}
        droite={
          <>
            <BoutonSon />
            <Bouton variante="secondaire" className="local-menu" onClick={ouvrirMenu}>
              Menu
            </Bouton>
          </>
        }
      />
      {enPause ? (
        <Ecran
          nom="pause"
          centre
          titre={heure === 'nuit' && k !== 'cartes' && k !== 'lies' ? 'La nuit est en pause' : 'La partie est en pause'}
          sous={
            <p className="m-0">
              {k === 'cartes' || k === 'lies'
                ? 'Le téléphone passait de main en main. Il reprend où il en était.'
                : heure === 'nuit'
                  ? 'Fermez tous les yeux, puis touchez Reprendre : le dernier appel est redonné.'
                  : `${String(noms.length)} joueurs, ${titre}.`}
            </p>
          }
          barre={
            <Bouton variante="primaire" onClick={reprendre}>
              Reprendre
            </Bouton>
          }
        />
      ) : relire === 'qui' ? (
        <Ecran
          nom="relire"
          titre="Qui revoit sa carte ?"
          sous={<p className="m-0">Touchez votre nom, puis prenez le téléphone pour vous.</p>}
          barre={
            <Bouton variante="secondaire" onClick={finirRelire}>
              Annuler
            </Bouton>
          }
        >
          <Grille label="Qui revoit sa carte ?" choisis={[]} onChoisir={setRelire} />
        </Ecran>
      ) : relire !== null ? (
        <LireSaCarte siege={relire} suite="Rendre le téléphone" onSuite={finirRelire} />
      ) : (
        <LEtape etape={etape ?? { k: 'fin' }} enPause={menu} />
      )}
      {menu && (
        <Menu
          revoir={!enPause && relire === null && CARTE_A_REVOIR.has(k)}
          onRevoir={() => {
            setMenu(false);
            setRelire('qui');
          }}
          onFermer={fermerMenu}
        />
      )}
    </>
  );
}

function LEtape({ etape, enPause }: { etape: Etape; enPause: boolean }) {
  switch (etape.k) {
    case 'cartes':
      return <LesCartes etape={etape} />;
    case 'endormir':
      return <Endormir key={etape.ensuite} etape={etape} enPause={enPause} />;
    case 'appel':
      return <Appel key={etape.role} etape={etape} enPause={enPause} />;
    case 'vision':
      return <Vision etape={etape} enPause={enPause} />;
    case 'rendormir':
      return <Rendormir key={etape.role} etape={etape} enPause={enPause} />;
    case 'lies':
      return <LesLies etape={etape} />;
    case 'aube':
      return <LAube enPause={enPause} />;
    case 'annonce':
      return <Annonce etape={etape} />;
    case 'election':
      return <Election />;
    case 'debat':
      return <Debat etape={etape} enPause={enPause} />;
    case 'vote':
      return <Vote etape={etape} enPause={enPause} />;
    case 'tir':
      return <Tir />;
    case 'succession':
      return <Succession />;
    case 'fin':
      return <FinLocale />;
  }
}

function Menu({ revoir, onRevoir, onFermer }: { revoir: boolean; onRevoir: () => void; onFermer: () => void }) {
  const { table, poser, fermer } = useLocal.getState();
  const [voix, setVoix] = useState(false);
  const meneur = useNomDuMeneur();
  if (voix) {
    return (
      <FeuilleBasse titre="La partie" onFermer={onFermer}>
        <div className="local-feuille">
          <ChoixMeneur />
          <Bouton variante="secondaire" onClick={() => setVoix(false)}>
            Retour au menu
          </Bouton>
        </div>
      </FeuilleBasse>
    );
  }
  return (
    <FeuilleBasse titre="La partie" onFermer={onFermer}>
      <div className="local-feuille">
        {revoir && (
          <Bouton variante="secondaire" onClick={onRevoir}>
            Revoir sa carte
          </Bouton>
        )}
        <div className="local-outils">
          <span>
            <BoutonRegles /> Les règles
          </span>
          <span>
            <BoutonReglages /> Les réglages
          </span>
        </div>
        <Bouton variante="secondaire" onClick={() => setVoix(true)}>
          Voix du meneur : {minuscule(meneur)}
        </Bouton>
        <Bouton variante="secondaire" onClick={fermer}>
          Quitter, la partie est gardée
        </Bouton>
        <Bouton
          variante="danger"
          arme={{
            libelle: 'Confirmer : tout arrêter',
            onConfirmer: () => {
              if (table !== null) poser(ranger(table));
            },
          }}
        >
          Arrêter la partie
        </Bouton>
        {lireVolume() <= 0 && <p className="t-corps m-0">Le son est coupé : la nuit, personne n’entendra son signal.</p>}
      </div>
    </FeuilleBasse>
  );
}
