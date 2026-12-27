/**
 * « Voix du meneur » : trois voix, ou aucune. Un toucher sur la ligne choisit,
 * le petit bouton fait entendre. Le même choix dans la préparation et au menu.
 */

import { lireVolume } from '@tombp/arcade';

import { Bouton } from '../components/caprices/index.js';
import { useSkinId, useVoix } from '../lib/partie.js';
import { aUnExtrait, ecouter, estEnregistree, useMeneur, VOIX } from './meneur.js';

export function ChoixMeneur() {
  const skin = useSkinId();
  const univers = useVoix().nomUnivers();
  const choix = useMeneur((etat) => etat.voix);
  const { choisir } = useMeneur.getState();
  return (
    <fieldset className="local-meneur">
      <legend>Voix du meneur</legend>
      <p className="t-statut m-0">Elle appelle les rôles et dit les grands moments. Les signaux sonnent toujours.</p>
      {VOIX.map((voix) => {
        const enregistree = estEnregistree(voix.id, skin);
        return (
          <div key={voix.id}>
            <label>
              <input type="radio" name="local-meneur" checked={choix === voix.id} onChange={() => choisir(voix.id)} />
              <span>
                <span>{voix.nom}</span>
                {!enregistree && <span className="local-absente">Pas encore enregistrée pour « {univers} »</span>}
              </span>
            </label>
            {aUnExtrait(voix.id, skin) && (
              <Bouton variante="secondaire" aria-label={`Écouter ${voix.nom}`} onClick={() => ecouter(voix.id, skin)}>
                Écouter
              </Bouton>
            )}
          </div>
        );
      })}
      <div>
        <label>
          <input type="radio" name="local-meneur" checked={choix === 'aucune'} onChange={() => choisir('aucune')} />
          <span>Sans voix</span>
        </label>
      </div>
      {lireVolume() <= 0 && <p className="t-corps m-0">Le son est coupé : vous n’entendrez rien.</p>}
    </fieldset>
  );
}

/** Le nom de la voix choisie, pour une ligne de menu. */
export function useNomDuMeneur(): string {
  const choix = useMeneur((etat) => etat.voix);
  return VOIX.find((voix) => voix.id === choix)?.nom ?? 'Sans voix';
}
