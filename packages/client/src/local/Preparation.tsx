/**
 * Avant la partie : les prénoms, dans l'ordre où l'on est assis, et les
 * quelques réglages qu'une table à un téléphone connaît. Tout est retenu sur
 * l'appareil : la fois d'après, il ne reste qu'à distribuer.
 */

import { BoutonSon } from '@tombp/arcade';
import { useRef, useState } from 'react';

import { autoComposition, compositionFor, IllegalActionError, MAX_PLAYERS, MIN_PLAYERS, type GameOptions } from '@garoutom/engine';

import { Bouton, Frise } from '../components/caprices/index.js';
import { Interrupteur } from '../components/Interrupteur.js';
import { FeuilleBasse } from '../components/partie/fil/FeuilleBasse.js';
import { atelier } from '../lib/atelier.js';
import { capitale } from '../lib/francais.js';
import { MAX_NAME_LENGTH } from '../lib/identity.js';
import { useVoix } from '../lib/partie.js';
import { useRetour } from '../lib/useRetour.js';
import { SKINS } from '../skins/registre.js';
import { distribuerLaTable, Ecran } from './commun.js';
import { useLocal } from './magasin.js';
import { aUneVoix } from './meneur.js';
import { sonnerLaMeute } from './NuitLocale.js';
import { manqueDesNoms, nomsEcrits, ROLES_LOCAUX, tableVide, type TableLocale } from './table.js';

/** Six lignes vides la première fois : on voit tout de suite combien il faut être. */
function lignesDe(noms: readonly string[]): string[] {
  return [...noms, ...Array.from({ length: Math.max(0, MIN_PLAYERS - noms.length) }, () => '')];
}

/** Ce que la donne réglée à la main a d'impossible, dit par le moteur. */
function refusDeLaDonne(table: TableLocale): string | null {
  const nombre = nomsEcrits(table.noms).length;
  if (nombre < MIN_PLAYERS || nombre > MAX_PLAYERS) return null;
  try {
    compositionFor(nombre, table.options);
    return null;
  } catch (erreur) {
    if (erreur instanceof IllegalActionError) return `${erreur.message} : changez les rôles.`;
    throw erreur;
  }
}

export function Preparation() {
  const table = useLocal((etat) => etat.table) ?? tableVide();
  const { poser, fermer } = useLocal.getState();
  const [feuille, setFeuille] = useState(false);
  const [raison, setRaison] = useState<string | null>(null);
  const liste = useRef<HTMLOListElement>(null);
  const voix = useVoix();
  useRetour(!feuille, fermer);

  const lignes = lignesDe(table.noms);
  const ecrits = nomsEcrits(lignes).length;
  const prevus = Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, ecrits));
  const donne = table.options.auto ? autoComposition(prevus) : table.options;

  const ecrire = (noms: string[]) => {
    setRaison(null);
    poser({ ...table, noms });
  };
  const viser = (rang: number) => {
    // La ligne ajoutée n'est là qu'au rendu suivant.
    setTimeout(() => liste.current?.querySelectorAll('input')[rang]?.focus(), 0);
  };
  const ajouter = () => {
    if (lignes.length >= MAX_PLAYERS) return;
    ecrire([...lignes, '']);
    viser(lignes.length);
  };
  const distribuer = () => {
    const manque = manqueDesNoms(lignes) ?? refusDeLaDonne(table);
    setRaison(manque);
    if (manque === null) distribuerLaTable({ ...table, noms: lignes });
    else if (ecrits < MIN_PLAYERS) viser(lignes.findIndex((nom) => nom.trim() === ''));
  };

  return (
    <>
      <Frise
        titre="Un seul téléphone"
        droite={
          <>
            <BoutonSon />
            <Bouton variante="secondaire" className="local-menu" onClick={fermer}>
              Accueil
            </Bouton>
          </>
        }
      />
      <Ecran
        nom="preparation"
        titre="Qui joue ?"
        sous={<p className="m-0">Les prénoms, dans l’ordre où vous êtes assis. Le téléphone sera le meneur.</p>}
        barre={
          <div className="local-lancer">
            {raison !== null && (
              <p className="local-raison" role="alert">
                {raison}
              </p>
            )}
            <Bouton variante="primaire" onClick={distribuer}>
              {ecrits < MIN_PLAYERS ? 'Distribuer les cartes' : `Distribuer ${String(ecrits)} cartes`}
            </Bouton>
          </div>
        }
      >
        <ol className="local-noms" ref={liste}>
          {lignes.map((nom, rang) => (
            // La ligne est une place à la table : son rang est son identité.
            <li key={rang}>
              <span aria-hidden="true">{rang + 1}</span>
              <input
                className="champ"
                value={nom}
                aria-label={`Prénom du joueur ${String(rang + 1)}`}
                placeholder="Prénom"
                maxLength={MAX_NAME_LENGTH}
                autoComplete="off"
                autoCapitalize="words"
                enterKeyHint="next"
                onChange={(event) => ecrire(lignes.map((avant, i) => (i === rang ? event.target.value : avant)))}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return;
                  event.preventDefault();
                  if (rang + 1 < lignes.length) viser(rang + 1);
                  else if (nom.trim() !== '') ajouter();
                }}
              />
              {(nom !== '' || lignes.length > MIN_PLAYERS) && (
                <Bouton
                  variante="outil"
                  aria-label={nom === '' ? `Retirer la ligne ${String(rang + 1)}` : `Retirer ${nom}`}
                  onClick={() => ecrire(lignes.filter((_, i) => i !== rang))}
                >
                  ×
                </Bouton>
              )}
            </li>
          ))}
        </ol>
        {lignes.length < MAX_PLAYERS && (
          <Bouton variante="secondaire" className="local-ajouter" onClick={ajouter}>
            Ajouter un joueur
          </Bouton>
        )}
        <button type="button" className="local-resume" aria-haspopup="dialog" onClick={() => setFeuille(true)}>
          <span>
            <strong>Rôles et réglages</strong>
            <span>
              {[voix.compteLoups(donne.loups), ...donne.roles.map((role) => voix.nomRole(role))].join(', ')} · débat de{' '}
              {String(Math.round(table.options.tempsJour / 60))}&nbsp;min
            </span>
          </span>
          <span aria-hidden="true">›</span>
        </button>
      </Ecran>
      {feuille && (
        <FeuilleBasse titre="Rôles et réglages" onFermer={() => setFeuille(false)}>
          <Reglages table={{ ...table, noms: lignes }} prevus={prevus} onPoser={(suivante) => poser(suivante)} />
        </FeuilleBasse>
      )}
    </>
  );
}

function Compteur({
  label,
  valeur,
  dire,
  min,
  max,
  pas,
  onChange,
}: {
  label: string;
  valeur: number;
  dire: string;
  min: number;
  max: number;
  pas: number;
  onChange: (valeur: number) => void;
}) {
  return (
    <div className="local-compteur" role="group" aria-label={label}>
      <span>{label}</span>
      <Bouton variante="secondaire" aria-label={`${label} : moins`} disabled={valeur <= min} onClick={() => onChange(Math.max(min, valeur - pas))}>
        −
      </Bouton>
      <output>{dire}</output>
      <Bouton variante="secondaire" aria-label={`${label} : plus`} disabled={valeur >= max} onClick={() => onChange(Math.min(max, valeur + pas))}>
        +
      </Bouton>
    </div>
  );
}

function Reglages({ table, prevus, onPoser }: { table: TableLocale; prevus: number; onPoser: (table: TableLocale) => void }) {
  const voix = useVoix();
  const { options } = table;
  const regler = (partiel: Partial<GameOptions>) => onPoser({ ...table, options: { ...options, ...partiel } });
  const enregistree = aUneVoix(options.skin);
  const minutes = Math.round(options.tempsJour / 60);
  return (
    <div className="local-feuille">
      <Interrupteur
        id="local-auto"
        label="Rôles choisis par le jeu"
        hint={`Équilibrés pour ${String(prevus)} joueurs.`}
        checked={options.auto}
        separe={false}
        onToggle={(auto) => regler(auto ? { auto } : { auto, ...autoComposition(prevus) })}
      />
      {!options.auto && (
        <>
          <Compteur
            label={capitale(voix.motLoups())}
            valeur={options.loups}
            dire={String(options.loups)}
            min={1}
            max={Math.max(1, Math.floor((prevus - 1) / 2))}
            pas={1}
            onChange={(loups) => regler({ loups })}
          />
          {ROLES_LOCAUX.map((role) => (
            <Interrupteur
              key={role}
              id={`local-${role}`}
              label={voix.nomRole(role)}
              hint={voix.descriptionRole(role)}
              checked={options.roles.includes(role)}
              onToggle={(oui) => regler({ roles: oui ? [...options.roles, role] : options.roles.filter((autre) => autre !== role) })}
            />
          ))}
        </>
      )}
      <p className="t-statut m-0">Les autres rôles du jeu se jouent avec un téléphone chacun.</p>
      <Compteur
        label="Débat"
        valeur={minutes}
        dire={`${String(minutes)}\u00a0min`}
        min={1}
        max={10}
        pas={1}
        onChange={(valeur) => regler({ tempsJour: valeur * 60 })}
      />
      <Interrupteur
        id="local-capitaine"
        label="Élire un capitaine"
        hint="Le premier matin. Sa voix compte double."
        checked={options.capitaine}
        onToggle={(capitaine) => regler({ capitaine })}
      />
      <Interrupteur
        id="local-meneur"
        label="Voix du meneur"
        hint={
          enregistree
            ? 'Elle appelle les rôles et dit les grands moments. Sans elle, les signaux suffisent.'
            : 'Pas encore enregistrée pour cet univers : les signaux et l’écran mènent la partie.'
        }
        checked={enregistree && table.meneur !== false}
        editable={enregistree}
        onToggle={(meneur) => onPoser({ ...table, meneur })}
      />
      <div className="local-sons" role="group" aria-label="Écouter les signaux de la nuit">
        <span>Les signaux de la nuit</span>
        <Bouton variante="secondaire" onClick={() => atelier.frapper(3)}>
          3 coups
        </Bouton>
        <Bouton variante="secondaire" onClick={() => sonnerLaMeute(options.skin)}>
          La meute
        </Bouton>
        <Bouton variante="secondaire" onClick={() => atelier.aube()}>
          La cloche
        </Bouton>
      </div>
      <fieldset className="local-univers">
        <legend>L’univers</legend>
        {SKINS.map((skin) => (
          <label key={skin.id}>
            <input type="radio" name="local-univers" checked={options.skin === skin.id} onChange={() => regler({ skin: skin.id })} />
            <span>{skin.univers}</span>
          </label>
        ))}
      </fieldset>
    </div>
  );
}
