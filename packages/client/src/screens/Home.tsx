/**
 * L'accueil : le dos de la boîte, habillé de « Caprices ».
 *
 * La fiche TBP-012 vit dans le catalogue du hub — titre, pitch, statut, tout
 * vient de là et de nulle part ailleurs (`DosDeBoite`). Le jeu n'écrit que
 * ses commandes, et son décor : la frise du village en tête, le frontispice du
 * Caprice 43 (« Le sommeil de la raison engendre des loups ») dans sa cuvette,
 * puis un pseudo (sans autofocus : le clavier masquerait les boutons), le code
 * en quatre cases, et la barre au pouce — « Ouvrir une table » au-dessus de
 * « Rejoindre », ou l'inverse quand on arrive par un lien d'invitation.
 *
 * C'est ici qu'on apprend la règle du village — rien ne se joue à moins de
 * six — sans qu'un panneau n'ait à la répéter.
 *
 * Sur le bureau (≥ 1024), le frontispice passe en planche (640 × 720) à
 * gauche, et les commandes se rangent dans la colonne de droite, sous le
 * titre : le pitch du catalogue vient après.
 *
 * Au téléphone, tout tient en un écran : l'image prend ce qui reste, le
 * pseudo et le bouton sont sous le pouce, le code se déplie d'un toucher et le
 * dos de la boîte (pitch, crédits) s'ouvre en feuille.
 *
 * Un bouton n'y est jamais éteint faute de pseudo : on le touche, il dit ce
 * qui manque et mène au champ.
 */

import { BoutonSon, DosDeBoite, fiche, LienArcade } from '@tombp/arcade';
import { useEffect, useId, useRef, useState, type ReactNode, type Ref } from 'react';

import { Bouton, Cuvette, Frise } from '../components/caprices/index.js';
import { Frontispice } from '../components/habit/Frontispice.js';
import { FeuilleBasse } from '../components/partie/fil/FeuilleBasse.js';
import { useEstLarge } from '../components/useEstLarge.js';
import { useEstTelephone } from '../components/useEstTelephone.js';
import { CODE_LENGTH, codeDeLUrl, normaliseCode, ouvrirTable, rejoindreTable } from '../lib/actions.js';
import { ARCADE_ID, loadName, MAX_NAME_LENGTH } from '../lib/identity.js';
import { guillemets } from '../lib/francais.js';
import { useVoix } from '../lib/partie.js';
import { useLocal } from '../local/magasin.js';

export function Home() {
  const [nom, setNom] = useState(loadName);
  // Un lien d’invitation (`?table=ABCD`) remplit le code d’avance : il ne
  // reste qu’à dire son nom.
  const [code, setCode] = useState(() => codeDeLUrl() ?? '');
  const invite = code.length === CODE_LENGTH && codeDeLUrl() === code;
  const [occupe, setOccupe] = useState(false);
  const large = useEstLarge();
  const telephone = useEstTelephone();
  const voix = useVoix();
  const idRaison = useId();
  const champNom = useRef<HTMLInputElement>(null);
  const champCode = useRef<HTMLInputElement>(null);
  // Ce qui manquait au dernier toucher : dit en toutes lettres sous le champ.
  const [manque, setManque] = useState<'pseudo' | 'code' | null>(null);

  const nomPropre = nom.trim();
  const manquant = (avecCode: boolean): 'pseudo' | 'code' | null =>
    nomPropre === '' ? 'pseudo' : avecCode && code.length !== CODE_LENGTH ? 'code' : null;
  /** Vrai si rien ne manque ; sinon le dit et mène au champ. */
  const verifier = (avecCode: boolean): boolean => {
    const quoi = manquant(avecCode);
    setManque(quoi);
    if (quoi === null) return true;
    (quoi === 'pseudo' ? champNom : champCode).current?.focus();
    return false;
  };

  // Les actions signalent elles-mêmes leurs échecs au joueur : jamais
  // d'alerte, jamais de fenêtre modale — un avis, qui s'efface de lui-même.
  const ouvrir = async () => {
    if (occupe || !verifier(false)) return;
    setOccupe(true);
    await ouvrirTable(nomPropre);
    setOccupe(false);
  };

  const rejoindre = async () => {
    if (occupe || !verifier(true)) return;
    setOccupe(true);
    await rejoindreTable(code, nomPropre);
    setOccupe(false);
  };

  // Ce qui manque s'efface dès que c'est écrit.
  const raisonNom = manque === 'pseudo' && nomPropre === '' ? 'Écrivez d’abord votre pseudo.' : '';
  const raisonCode = manque === 'code' && code.length !== CODE_LENGTH ? 'Il manque le code : quatre lettres.' : '';

  const boutonOuvrir = (variante: 'primaire' | 'secondaire') => (
    <Bouton
      variante={variante}
      onClick={() => void ouvrir()}
      disabled={occupe}
    >
      Ouvrir une table
    </Bouton>
  );
  const boutonRejoindre = (variante: 'primaire' | 'secondaire') => (
    <Bouton
      variante={variante}
      onClick={() => void rejoindre()}
      disabled={occupe}
    >
      Rejoindre
    </Bouton>
  );
  // La table du téléphone : ni pseudo, ni code, ni réseau.
  const partieGardee = useLocal((etat) => (etat.table?.partie ?? null) !== null);
  const boutonLocal = (
    <Bouton variante="secondaire" className="accueil-local" onClick={() => useLocal.getState().ouvrir()}>
      {partieGardee ? 'Un seul téléphone : reprendre' : 'Un seul téléphone pour tous'}
    </Bouton>
  );
  const champPseudo = (
    <Champ
      ref={champNom}
      id="pseudo"
      label="Votre pseudo"
      value={nom}
      onChange={setNom}
      maxLength={MAX_NAME_LENGTH}
      placeholder="Jean-Mi"
      autoComplete="nickname"
      onEntree={() => void (invite ? rejoindre() : ouvrir())}
      raison={raisonNom}
      idRaison={`${idRaison}-nom`}
    />
  );
  const cases = (
    <CodeEnCases
      ref={champCode}
      id="code"
      label="Code de la table"
      value={code}
      onChange={(valeur) => setCode(normaliseCode(valeur))}
      onEntree={() => void rejoindre()}
      raison={raisonCode}
      idRaison={`${idRaison}-code`}
    />
  );

  if (telephone) {
    return (
      <AccueilTelephone
        champ={champPseudo}
        cases={cases}
        ouvrir={boutonOuvrir}
        rejoindre={boutonRejoindre}
        local={boutonLocal}
        codeInvite={invite ? code : null}
        legende={guillemets(voix.legendeEcran('accueil'))}
      />
    );
  }

  const legende = (
    <p className="t-legende m-0 text-center" data-legende="accueil">
      {guillemets(voix.legendeEcran('accueil'))}
    </p>
  );

  return (
    <div data-testid="accueil" className="flex h-full min-h-0 flex-col overflow-y-auto bg-fond text-encre">
      <Frise titre="Thiercelieux" />

      <div className="flex flex-1 flex-col lg:mx-auto lg:grid lg:w-full lg:max-w-[1400px] lg:grid-cols-[640px_minmax(0,1fr)] lg:items-start lg:gap-16 lg:px-8 lg:pt-8">
        {/* Le frontispice : bandeau sur le téléphone, planche sur le bureau. */}
        <div className="flex flex-col gap-3 px-4 pt-4 lg:p-0">
          <Cuvette className="overflow-hidden">
            <Frontispice format={large ? 'portrait' : 'bandeau'} motif="yeux" />
          </Cuvette>
          {legende}
        </div>

        <DosDeBoite id={ARCADE_ID} className="min-h-0! flex-1 lg:p-0!">
          <div className="flex w-full flex-col gap-4">
            {champPseudo}

            {large && boutonOuvrir(invite ? 'secondaire' : 'primaire')}

            <div className="flex flex-wrap items-end gap-4">
              {cases}
              {large && boutonRejoindre(invite ? 'primaire' : 'secondaire')}
            </div>

            <div className="flex flex-col items-start gap-1">
              {boutonLocal}
              <p className="t-statut m-0">Autour d’une vraie table : l’appareil passe de main en main, puis mène la nuit.</p>
            </div>

            <p className="t-statut m-0">
              Une partie se tient à six joueurs au moins. Le code d'une table compte quatre lettres —
              celles qui ne se recopient pas en chiffre.
            </p>
          </div>
        </DosDeBoite>
      </div>

      {/* La barre au pouce : collée en bas du téléphone, au-dessus de l'indicateur d'accueil. */}
      {!large && (
        <div
          role="group"
          aria-label="Votre action"
          className="barre-pouce sticky bottom-0 mt-4"
          style={{
            height: 'auto',
            gap: 4,
            paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))',
          }}
        >
          {invite ? (
            <>
              {boutonRejoindre('primaire')}
              {boutonOuvrir('secondaire')}
            </>
          ) : (
            <>
              {boutonOuvrir('primaire')}
              {boutonRejoindre('secondaire')}
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** L'accueil du téléphone : un écran, une main, rien à faire défiler. */
function AccueilTelephone({
  champ,
  cases,
  ouvrir,
  rejoindre,
  local,
  codeInvite,
  legende,
}: {
  champ: ReactNode;
  cases: ReactNode;
  ouvrir: (variante: 'primaire' | 'secondaire') => ReactNode;
  rejoindre: (variante: 'primaire' | 'secondaire') => ReactNode;
  /** « Un seul téléphone » : l'autre façon de jouer. */
  local: ReactNode;
  /** Le code du lien d'invitation, si l'on arrive par là. */
  codeInvite: string | null;
  legende: string;
}) {
  const boite = fiche(ARCADE_ID);
  const [avecCode, setAvecCode] = useState(codeInvite !== null);
  const [boiteOuverte, setBoiteOuverte] = useState(false);
  // Le titre de l'onglet, que `DosDeBoite` pose ailleurs.
  useEffect(() => {
    document.title = `${boite.title} · ${boite.id}`;
  }, [boite]);

  return (
    <div data-testid="accueil" className="accueil-tel">
      <header className="accueil-tel-tete">
        <LienArcade id={ARCADE_ID} />
        <BoutonSon />
      </header>
      <div className="accueil-tel-image" aria-hidden="true">
        <Frontispice format="portrait" remplir />
      </div>
      <div className="accueil-tel-titre">
        <h1 className="m-0">{boite.title}</h1>
        <p className="t-corps m-0">{codeInvite === null ? boite.subtitle : `On vous attend à la table ${codeInvite}.`}</p>
      </div>
      <div role="group" aria-label="Votre action" className="accueil-tel-action">
        {champ}
        {avecCode ? (
          <>
            {cases}
            {rejoindre('primaire')}
          </>
        ) : (
          ouvrir('primaire')
        )}
      </div>
      <div className="accueil-tel-suite">
        {local}
        <Bouton variante="secondaire" onClick={() => setAvecCode(!avecCode)}>
          {avecCode ? 'Ouvrir une table' : 'J’ai un code'}
        </Bouton>
        <Bouton variante="secondaire" onClick={() => setBoiteOuverte(true)}>
          Le jeu
        </Bouton>
      </div>
      {boiteOuverte && (
        <FeuilleBasse titre="Au dos de la boîte" onFermer={() => setBoiteOuverte(false)}>
          <p className="t-legende m-0" data-legende="accueil">
            {legende}
          </p>
          <p className="t-corps mt-3 mb-0">{boite.blurb}</p>
          <p className="t-corps mt-3 mb-0">
            Une partie se tient à six joueurs au moins. Le code d’une table compte quatre lettres. Avec un seul téléphone, il
            passe de main en main pour les cartes, puis mène la nuit au milieu de la table.
          </p>
          <p className="t-statut mt-3 mb-0">
            {boite.id} · {boite.genre} · {boite.players} · {String(boite.year)}
          </p>
          <p className="t-statut m-0">
            Fait par{' '}
            <a className="accueil-tel-lien" href="https://www.tombp.fr" target="_blank" rel="noopener noreferrer">
              Tomi-Tom
            </a>
          </p>
        </FeuilleBasse>
      )}
    </div>
  );
}

/** Ce qui manque, dit sous le champ : en toutes lettres, et annoncé. */
function Raison({ id, texte }: { id: string; texte: string }) {
  if (texte === '') return null;
  return (
    <p id={id} role="alert" className="champ-raison t-corps m-0">
      {texte}
    </p>
  );
}

/** Un champ du recueil : l'étiquette au-dessus (`--t-rubrique`), un creux, un filet. */
function Champ({
  id,
  label,
  value,
  onChange,
  placeholder,
  maxLength,
  autoComplete,
  onEntree,
  raison = '',
  idRaison,
  ref,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (valeur: string) => void;
  placeholder: string;
  maxLength?: number;
  autoComplete?: string;
  /** La touche Entrée valide le formulaire sans aller chercher le bouton. */
  onEntree?: () => void;
  /** Ce qui manque ici, s'il manque quelque chose. */
  raison?: string;
  idRaison: string;
  ref?: Ref<HTMLInputElement>;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="t-rubrique" style={{ color: 'var(--encre-2)' }}>
        {label}
      </label>
      {/* Pas d'`autoFocus` : le clavier masquerait les boutons (SPEC § 5.17).
          `text-base` et pas moins : sous seize pixels, Safari iOS zoome sur le
          champ à la mise au point et n'en revient pas. */}
      <input
        ref={ref}
        id={id}
        value={value}
        aria-invalid={raison !== '' || undefined}
        aria-describedby={raison === '' ? undefined : idRaison}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && onEntree) onEntree();
        }}
        placeholder={placeholder}
        maxLength={maxLength}
        autoComplete={autoComplete}
        className="champ text-base"
      />
      <Raison id={idRaison} texte={raison} />
    </div>
  );
}

/**
 * Le code de table en quatre cases (SPEC § 5.17) : 56 × 64, une lettre par
 * case, un filet inférieur. Une seule vraie zone de saisie, posée sur les
 * cases — le collage se répartit tout seul, le clavier est celui du système,
 * le lecteur d'écran trouve un champ nommé. Les cases ne sont que le dessin
 * de ce qu'elle contient ; celle qui attend la prochaine lettre est soulignée
 * plus fort tant que le champ a le focus.
 */
function CodeEnCases({
  id,
  label,
  value,
  onChange,
  onEntree,
  raison = '',
  idRaison,
  ref,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (valeur: string) => void;
  onEntree?: () => void;
  raison?: string;
  idRaison: string;
  ref?: Ref<HTMLInputElement>;
}) {
  const [focus, setFocus] = useState(false);
  const cases: ReactNode[] = [];
  for (let rang = 0; rang < CODE_LENGTH; rang += 1) {
    const courante = focus && rang === Math.min(value.length, CODE_LENGTH - 1);
    cases.push(
      <span
        key={rang}
        aria-hidden="true"
        data-case-code={rang}
        className="t-code flex items-center justify-center"
        style={{
          width: 56,
          height: 64,
          background: 'var(--creux)',
          borderBottom: `${courante ? 3 : 1.5}px solid var(--filet)`,
          letterSpacing: 0,
        }}
      >
        {value.charAt(rang)}
      </span>,
    );
  }
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="t-rubrique" style={{ color: 'var(--encre-2)' }}>
        {label}
      </label>
      <div
        className="relative flex gap-2 focus-within:outline-2 focus-within:outline-offset-4"
        style={{ width: CODE_LENGTH * 56 + (CODE_LENGTH - 1) * 8, outlineColor: 'var(--etat-focus, var(--encre))' }}
      >
        {cases}
        <input
          ref={ref}
          id={id}
          aria-invalid={raison !== '' || undefined}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && onEntree) onEntree();
          }}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          placeholder=""
          inputMode="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={CODE_LENGTH * 4}
          aria-describedby={raison === '' ? `${id}-aide` : idRaison}
          // Transparent, pas translucide : le texte et le curseur sont dessinés
          // par les cases. `text-base` pour que iOS ne zoome pas.
          className="absolute inset-0 size-full bg-transparent text-base"
          style={{ border: 0, color: 'transparent', caretColor: 'transparent', outline: 'none' }}
        />
      </div>
      <span id={`${id}-aide`} className="sr-only">
        Quatre lettres.
      </span>
      <Raison id={idRaison} texte={raison} />
    </div>
  );
}
