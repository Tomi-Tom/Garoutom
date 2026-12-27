# Garoutom

**TBP-012** · Les loups-garous de Thiercelieux en ligne, de 6 à 18 joueurs : des nuits où l'on se méfie,
des jours où l'on accuse. Vingt et un rôles, six univers au choix.

- En ligne : https://garoutom.tombp.fr
- Statut : en ligne dans l'arcade ; la table est ouverte et jouable
- Dépôt : https://github.com/Tomi-Tom/Garoutom

## Reprendre en 2 minutes

Prendre **Node 24**. `package.json` annonce « 20 ou plus », mais Vitest et Wrangler, dans les versions
verrouillées, demandent au moins 22.19.

```bash
npm install
npm run dev          # serveur sur le port 3004 + page sur http://localhost:5177
```

`npm run dev` compile le moteur, puis lance les deux. Séparément : `npm run dev:server` et
`npm run dev:client`. Un téléphone du même Wi-Fi peut ouvrir l'adresse « Network » affichée par Vite.

**Tester seul.** Il faut six joueurs : créer une table, puis y faire asseoir des robots.

```bash
npm run robots -- ABCD 5                                # cinq robots rejoignent la table ABCD
npm run robots -- --creer 8 --lancer --vitesse rapide   # une partie entière entre robots
```

Autres options : `--bavards`, `--rejouer`, `--sortir`, `--delai-max-ms N`, `--url ws://hote:port/ws`.

**Soirée sur le même réseau.** `npm run serve` construit la page et sert tout sur le port 3004, en
affichant l'adresse à donner aux amis ; ensuite `npm start` suffit. Arrêter avec Ctrl+C.

Avant de livrer :

```bash
npm run typecheck    # les quatre paquets
npm test             # moteur, serveur, page, worker
npm run build        # la page de production
```

`npm run chaos -w @garoutom/server` fait jouer des robots pendant qu'il coupe des connexions et
redémarre le serveur : à lancer après tout changement du réseau (`-- --help` pour les options).

## Où est quoi

```
packages/
  engine/   les règles, en TypeScript pur : ni réseau, ni horloge
  server/   les tables, les délais, la sauvegarde ; robots et banc de chaos dans scripts/
  worker/   le serveur en production (Cloudflare Worker + Durable Object)
  client/   la page (React, Vite, Tailwind) et les six univers
docs/       règles, univers, contrat du serveur, robustesse, décisions, maquettes
vendor/     copie figée du paquet commun @tombp/arcade
```

À ouvrir en premier :

- **Règles** : `packages/engine/src/game.ts` (déroulé), `types.ts` (rôles), `options.ts`
- **Ce que chacun a le droit de voir** : `packages/engine/src/views.ts`
- **Réseau** : `packages/engine/src/protocol.ts` (messages, délais), `channel.ts` (connexion)
- **Serveur** : `packages/server/src/rooms.ts` (tables), `hub.ts` (aiguillage), `store-fichier.ts` (sauvegarde)
- **Production** : `packages/worker/src/tables.ts` (l'objet qui tient tout), `stockage.ts`, `porte.ts`
- **Page** : `packages/client/src/main.tsx`, `App.tsx`, puis `screens/Home.tsx`, `Salon.tsx`, `Partie.tsx`
- **Écrans de partie** : `packages/client/src/components/partie/EcranJour.tsx`, `nuit/`, `Fin.tsx`
- **Univers** : `packages/client/src/skins/registre.ts` ; **styles** : `packages/client/src/styles.css`

## Comment ça marche

1. Un joueur vote ou utilise son pouvoir : la page envoie `game:action` par WebSocket (une connexion qui
   reste ouverte) sur `/ws`.
2. **Le serveur seul décide**, avec le moteur, et enregistre la table.
3. Chacun reçoit un `sync` filtré par `viewFor` : aucun rôle secret ne part vers le mauvais téléphone.

**État.** En production, toutes les tables sont dans un seul Durable Object (un petit serveur à
exemplaire unique chez Cloudflare) et dans son stockage : elles **survivent à un redéploiement**. Avec
`npm start`, elles sont dans `.garoutom-data/tables.json`. `npm run dev` ne garde rien.

**Coupure.** Le navigateur garde un jeton (`garoutom.jetons`) et la page se reconnecte seule. Un joueur est
marqué absent après 60 s ; sa place reste à lui, mais une option le fait mourir d'abandon après 5 min.
La partie se met en pause si plus aucun vivant n'est connecté.

**Robots.** De simples joueurs connectés de l'extérieur, qui jouent des coups permis au hasard.

## L'univers et le téléphone

La direction s'appelle « Caprices » : une planche de gravure à l'encre. Le même jeu change d'habit :
Thiercelieux, Shiganshina, Gilets Jaunes, Far West, Pirates, Open Space. Polices Source Serif 4 et IM
Fell French Canon, livrées avec le jeu. Les sons sont fabriqués par le code.

**Le téléphone est le format de départ**, le grand écran s'y ajoute à partir de 64rem
(`packages/client/src/components/useEstLarge.ts`). La mise en page commune est dans
`packages/client/src/components/caprices/Gabarit.tsx`. Les dessins de `components/habit/` sont générés
par `docs/design/caprices/generateurs/` : ne pas les retoucher à la main.

## Un seul téléphone

De 6 à 18 autour d'un seul appareil, sans compte ni serveur : `packages/client/src/local/`. Le jeu est le
meneur. Chacun lit sa carte en gardant le doigt dessus ; la nuit, un signal et une phrase appellent chaque
rôle. Seuls les rôles de base s'y jouent.

- **Le secret d'abord** : signaux, phrases et durées sont les mêmes pour un rôle vivant ou mort.
- **Les voix du meneur** : trois au choix, enregistrées à l'avance, jamais la voix de l'appareil. Un fichier
  posé dans `local/meneur/<voix>/<univers>/<phrase>.mp3` est pris à la construction suivante ; s'il manque, les
  signaux et l'écran mènent seuls. Elles sont fabriquées sur GitHub, depuis la branche `voix-meneur`, avec
  Qwen3-TTS (licence Apache 2.0) : des voix inventées, qui n'imitent personne.

## Vérifications

Chaque envoi sur `mobile` lance `.github/workflows/verifier.yml` : règles, types, construction, puis une
machine par ligne de `verifs/plan.txt`, qui joue au jeu dans un navigateur muet et garde ses captures.
Après une publication, `en-ligne.yml` ouvre la vraie adresse sur un téléphone et un ordinateur.

## Mise en ligne

Toujours **le serveur d'abord, la page ensuite** (décision D24).

1. **Le serveur, à la main** : `npx wrangler login` une fois, puis `npm run worker:deploy`. Une garde
   refuse si des parties sont en cours ; elle a besoin du secret `ADMIN_TOKEN` dans l'environnement.
   Pour passer outre : `npm run deploy -w @garoutom/worker -- --force`, moteur déjà compilé.
2. **La page, toute seule** : chaque push sur `main` est reconstruit par Vercel (`vercel.json`).

Santé du serveur : https://garoutom.yamstom-worker.workers.dev/health

Pour essayer le worker sur ce PC : `npm run worker:dev` (port 8787).

| Variable | Où | Rôle |
|---|---|---|
| `VITE_CHANNEL_URL` | **réglages du projet Vercel** | adresse du serveur, lue à la construction |
| `ORIGINES` | `packages/worker/wrangler.toml` | sites admis |
| `ADMIN_TOKEN` | secret Cloudflare et environnement local | garde de déploiement |
| `GAROUTOM_WORKER_URL` | environnement local | serveur interrogé par la garde |
| `PORT`, `HOST` | serveur Node | port (3004) et interface d'écoute |
| `GAROUTOM_DATA` | serveur Node | dossier de sauvegarde, `off` pour ne rien écrire |
| `GAROUTOM_ORIGINES`, `GAROUTOM_PROXY`, `GAROUTOM_CLIENT` | serveur Node | sites admis en plus, proxy de confiance, dossier de la page |

## Pièges connus

- `VITE_CHANNEL_URL` n'est **pas** dans `vercel.json`, contrairement aux autres jeux : sans elle, la page
  cherche le serveur sur Vercel et ne trouve rien.
- `.garoutom-data/tables.json` contient les jetons des joueurs : ne pas le partager.
- **Le port 5177 est aussi celui de Motustom** : ne pas lancer les deux jeux en même temps.
- Dans `packages/worker/wrangler.toml`, le commentaire « à décommenter » au-dessus d'`ORIGINES` est périmé : la ligne est
  active. Une migration déjà déployée ne se retire jamais de ce fichier.
- Changer une fiche au hub ne change rien ici tant que l'archive de `vendor/` n'est pas remplacée.

## Documentation

- [docs/README.md](docs/README.md) : le sommaire ; [docs/RULES.md](docs/RULES.md) : les règles numérotées
- [docs/SKINS.md](docs/SKINS.md) : créer un univers ; [docs/design/caprices/SPEC.md](docs/design/caprices/SPEC.md) : la direction visuelle
- [docs/CONTRAT-SERVEUR.md](docs/CONTRAT-SERVEUR.md) et [docs/ROBUSTESSE.md](docs/ROBUSTESSE.md) : serveur, coupures, reprises
- [docs/DECISIONS.md](docs/DECISIONS.md) : les choix ; [docs/CHANTIER-TABLE.md](docs/CHANTIER-TABLE.md) : le chantier de la table
