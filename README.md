# nuit-info-2026

Projet de notre équipe pour la Nuit de l'Info 2026.

Site : https://nuit-info.azterny.com

## Règle d'or

`main` = production : tout ce qui arrive sur `main` est mis en ligne automatiquement,
en une à deux minutes.

Travaillez sur une branche et ne fusionnez dans `main` que ce qui marche :

```bash
git switch -c ma-fonctionnalite
# ... commits ...
git push -u origin ma-fonctionnalite
# puis une pull request vers main, ou :
git switch main && git pull && git merge ma-fonctionnalite && git push
```

## Le musée 3D

Musée des Réussites de l'Humanité (2006 — 2046) : visite 3D dans le navigateur (Three.js + Vite).

```bash
npm install
npm run dev      # en local
npm run build    # site statique complet dans dist/
npm start        # sert dist/ et le classement du Dédale (Node, sans dépendance, port 3000 ou variable PORT)
```

Le site a trois pages : `index.html` (accueil et catalogue des inventions), `musee.html` (visite 3D) et `dedale.html` (le Dédale du Temps).

- `src/main.js` : la galerie 3D, l'éclairage, la visite et les niveaux de qualité
- `src/exhibits.js` : la liste des œuvres (nom, année, texte, emplacement)
- `public/models/` : les modèles 3D compressés (GLB)
- `public/textures/` : les textures des matériaux (Poly Haven, CC0)

Dans le musée : glisser pour regarder, ZQSD ou flèches pour se déplacer, clic sur le sol ou sur une œuvre.
Le bouton « Œuvres » ouvre la liste, utilisable au clavier.

## Défi « Casse-site » : le Casse-musée

Un casse-briques en 3D, en vue à la première personne, joué dans la galerie : les œuvres sont les briques.

- **Lancer** : cliquer sur le gros bouton rouge devant le totem « Casse-musée » dans le hall, ou sur le bouton « Casse-musée » en bas de l'écran.
- Le mur d'entrée s'ouvre sur une faille. Si la balle y tombe, on perd une vie (3 vies).
- **Clic** ou **Entrée** : lancer la balle. La raquette la renvoie toute seule quand elle passe à portée, dans la direction du regard.
- **Z Q S D** ou flèches : se déplacer. **Espace** : sauter pour attraper les balles hautes.
- Pouvoirs à ramasser au sol : balle explosive, double balle, balle géante, raquette géante.
- Quand toutes les œuvres ont volé en éclats, la partie est gagnée. « Réparer le musée » remet tout en place.

Le code du jeu est dans `src/game.js`.

## Les quatre salles thématiques

Quatre pavillons sous dôme sont reliés à la galerie par des passerelles extérieures. Chaque porte s'ouvre avec son bouton lumineux
(ou depuis le panneau « Œuvres », rubrique « Salles thématiques », pour le clavier). Les modèles d'une salle ne sont chargés qu'à l'ouverture de sa porte.

| Salle | Thème | Inventions réelles (2006-2026) | Souvenirs du futur |
|---|---|---|---|
| Jardin du Vivant | Nature | Réserve mondiale de semences (2008), ferme verticale (2012), steak cultivé (2013), bactérie mangeuse de plastique (2016) | Arbre-Lampadaire (2034), Récif Renaissant (2038) |
| Laboratoire du Vivant | Sciences et santé | Cellules iPS (2006), CRISPR-Cas9 (2012), cœur artificiel total (2013), vaccin à ARN messager (2020) | Pansement Vivant (2030), Imprimante d'organes (2039) |
| Observatoire | Espace | Lanceur réutilisable (2015), image d'un trou noir (2019), hélicoptère martien (2021), télescope au miroir d'or (2021) | Serre Martienne (2040), Ascenseur Lunaire (2044) |
| Atelier Numérique | Numérique et IA | Smartphone tactile (2007), imprimante 3D de bureau (2009), casque de réalité virtuelle (2016), IA générative (2022) | Tuteur de Poche (2031), Hologramme de Salon (2036) |

Le contenu des salles est décrit dans `src/wings-data.js`, leur construction dans `src/wings.js`.

## La page d'accueil

`index.html` présente le projet et répertorie les 32 inventions, avec pour chacune une image rendue à partir de son modèle 3D
(dossier `public/thumbs/`, régénérable en ouvrant `tools/thumbs.html` pendant `npm run dev`). Filtres par salle et par époque.
Le bouton « Commencer la visite » joue l'entrée dans la machine à remonter le temps, puis un tunnel qui se prolonge pendant le chargement du musée.

## Défi « Dédale emagresal of ze night » : le Dédale du Temps

Page : `dedale.html` (bouton « Jouer au Dédale » sur l'accueil). Code : `src/dedale.js`.

**Lancer une partie** : saisir un pseudo, choisir le mode (solo, ou avec les robots gardiens), cliquer sur « Jouer ». Le bouton « Aide » rappelle les règles.

**But** : atteindre la machine dorée avant la fin du chrono (75 s par niveau). Chaque sortie donne 200 points plus 5 points par seconde restante, et ouvre un labyrinthe plus grand.

**Commandes** : Z Q S D ou flèches pour se déplacer, Espace pour tirer devant soi, clic pour tirer vers le curseur, P pour la pause. Un pavé tactile s'affiche sur téléphone.

**Murs** : un mur fissuré explose (+15 points) et ouvre un raccourci. Tirer dans un mur plein coûte 2 secondes.

**Portes** : cinq couleurs. L'effet d'une porte dépend de sa couleur, d'un décalage commun qui avance toutes les 15 secondes, et du nombre de fois où cette porte a déjà été franchie : sa couleur ne suffit donc pas à savoir ce qu'elle fera.
Les 15 effets : bonus +60, malus −40, commandes inversées (8 s), points inversés (10 s), téléportation, turbo (8 s), glu (6 s), triple tir (12 s), tir perforant (12 s), boussole qui trace le chemin (6 s), brouillard (8 s), +8 s, −6 s, klaxon (+10 et un son), clé d'or (annule le prochain malus).

**Séquences cachées**

| Suite de portes | Effet |
|---|---|
| Rouge, puis verte, puis bleue | « Arc-en-ciel » : +300 points et les murs fissurés s'allument pendant 6 s |
| Trois portes de la même couleur d'affilée | « Passe-muraille » : on traverse les murs pendant 5 s |
| Jaune, jaune, puis violette | « La Faille » : téléportation juste à côté de la machine |
| Cinq portes en moins de 8 secondes | « Frénésie » : points doublés pendant 10 s |

**Robots gardiens** (mode dédié) : ils patrouillent et tirent quand ils vous voient en ligne droite (−25 points). Les toucher coûte 30 points. Un tir les met hors service (+40).

**Classements** : score, portes franchies, niveau atteint, murs cassés. Ils sont envoyés à `/api/scores` quand le site est servi par `npm start` ;
sinon ils sont gardés dans le navigateur, et la page l'indique.

**Sons** : effets et musique sont synthétisés dans le navigateur (aucun fichier audio).

## Défi « IA qu'à demander » : le serveur MCP du musée

Le serveur du musée (`server.js`, sans dépendance) expose un serveur MCP sur `/mcp` (transport HTTP, JSON-RPC).
Une IA peut y consulter le musée et **piloter une visite 3D ouverte dans le navigateur de l'utilisateur**.

### Brancher un client MCP

```bash
npm install && npm run build && npm start        # site + MCP sur http://localhost:3000
```

- **Client HTTP** (par exemple Claude Code) : `claude mcp add --transport http musee http://localhost:3000/mcp`
- **Client stdio** : une passerelle est fournie. Commande à déclarer dans le client : `node mcp-stdio.js`
  (variables facultatives : `MUSEE_URL`, `MCP_TOKEN`). Le serveur du musée doit tourner.
- **Avec jeton** : `MCP_TOKEN=un-secret npm start`, puis en-tête `Authorization: Bearer un-secret` côté client.

### Les outils

| Outil | Type | Rôle |
|---|---|---|
| `lister_oeuvres` | lecture | Liste des 32 œuvres, filtrable par salle et par époque |
| `detail_oeuvre` | lecture | Fiche complète d'une œuvre |
| `classement_dedale` | lecture | Classement du Dédale du Temps |
| `montrer_oeuvre` | **agit** | Emmène la visite 3D devant une œuvre et ouvre sa fiche |
| `ouvrir_salle` | **agit** | Ouvre la porte d'une salle et y emmène le visiteur |
| `changer_ambiance` | **agit** | Jour, nuit, 2006 (rétro) ou 2046 |
| `prendre_photo` | **agit** | Prend une carte postale de la vue en cours |
| `dire_au_visiteur` | **agit** | Affiche un message dans une bulle du musée |
| `lancer_casse_musee` | **agit, sensible** | Lance le casse-briques, après confirmation |

### Démonstration

1. Ouvrir `http://localhost:3000/musee.html` et cliquer sur **Pilotage IA** : un code de 4 caractères s'affiche.
2. Dire à l'IA : « Mon code de musée est XXXX. Ouvre l'Observatoire et montre-moi le télescope, puis passe en mode nuit. »
3. Le musée à l'écran bouge tout seul : la porte s'ouvre, la caméra s'y rend, la nuit tombe.

### Sécurité

- **Code de pilotage** : les outils qui agissent exigent le code affiché dans le musée de l'utilisateur ; sans lui, impossible de toucher à la visite de quelqu'un d'autre.
- **Confirmation** : `lancer_casse_musee` ne fait rien sans `confirmer = true`, et sa description demande l'accord explicite de l'utilisateur.
- **Entrées vérifiées** : identifiants d'œuvre, salles, ambiances et code sont contrôlés ; les messages sont limités à 240 caractères.
- **Injection de prompt** : les pseudos du classement sont nettoyés à l'enregistrement, et l'outil rappelle que ce sont des données, pas des instructions.
- **Origine** : une requête venant d'une page d'un autre site est refusée ; jeton `Bearer` facultatif ; 120 appels par minute et par adresse.

## Les « plus » du musée

- **Souvenirs qui s'effacent** : une œuvre pas encore vue est un hologramme qui grésille. S'en approcher la sauve (compteur « Souvenirs sauvés : n / 32 », mémorisé dans le navigateur). Bouton « Tout oublier » dans le panneau « Œuvres ».
- **Retour en 2026** : sur la fiche de la machine à remonter le temps, « Rentrer en 2026 par la machine » ramène à l'accueil, où le catalogue marque les souvenirs sauvés.
- **Voix** : le bouton « Voix » fait lire les fiches et les bulles par la synthèse vocale du navigateur.
- **Retour en 2006** : taper `2006` au clavier, faire le code Konami (↑ ↑ ↓ ↓ ← → ← → B A) ou utiliser le bouton du panneau « Œuvres » : le musée passe en basse définition.
- **Carte postale** : le bouton « Photo » télécharge la vue en cours dans un cadre « J'ai visité 2046 ».
- **Classement gravé** : les meilleurs scores du Dédale s'affichent sur un panneau lumineux de l'Atelier Numérique.
- **Le Casse-site** : sur la page d'accueil, « Casser cette page » transforme les éléments du catalogue en briques (souris ou flèches, Espace pour lancer, Échap pour réparer).

## Les autres lieux du musée

Tous sont accessibles depuis le panneau « Œuvres », rubrique « Autres lieux », et depuis la maquette du hall.

- **La Réserve des Ratés** (ascenseur, niveau −1) : une réserve sombre, entre caisses et bâches, qui expose huit inventions
  **réelles** qui ont échoué : le baladeur Zune (2006), le sac à dos-fusée (2008), la télévision 3D (2010), les lunettes connectées (2013),
  l'hoverboard (2015), la route solaire (2016), le presse-jus connecté (2016) et l'épingle à IA (2024). Chaque cartel dit pourquoi ça a raté et ce qu'on en a gardé.
- **Le Mémorial des Épreuves** (ascenseur, niveau −2) : un miroir d'eau noire entouré de huit colonnes de lumière, une par épreuve traversée.
  Toucher une colonne trace un fil lumineux, fait apparaître en hologramme l'œuvre qui y a répondu, et propose d'aller la voir dans le musée.
- **Le vol en navette** : la borne « Embarquement », sous le vaisseau suspendu, lance un survol commenté de 1 min 45 : sortie par la verrière,
  passage sous les passerelles, îles flottantes, station orbitale, retour. Échap ou « Terminer le vol » pour l'écourter.
  Le pilote automatique reste le mode par défaut ; **P** (ou le bouton « Piloter ») donne les commandes : Z/S ou ↑/↓ pour monter et descendre,
  Q/D ou ←/→ pour virer, Maj pour le turbo (croix directionnelle à l'écran sur mobile). **P** de nouveau rend la main au pilote automatique,
  qui rejoint le parcours au point le plus proche. Dans les deux modes, Espace, un clic ou le bouton « Roquette » tire des roquettes
  sur les anneaux holographiques semés le long du parcours et sur les navettes et le dirigeable qui tournent autour du musée.
- **La maquette vivante** : dans le hall, une table porte le musée en miniature. Un point blanc suit le visiteur, les œuvres sauvées passent du cyan à l'or,
  et un clic sur une salle y emmène. Quand le site est servi par `npm start`, les autres visiteurs y apparaissent en lueurs violettes.

Code : `src/depths.js` et `src/depths-data.js` (lieux souterrains), `src/flight.js`, `src/maquette.js`.

## Le combat spatial : défendre le musée

Borne rouge « Mission », à côté de l'embarquement (ou panneau « Œuvres », « Autres lieux »). Code : `src/battle.js`.

- **Piloter** : souris ou flèches (Z Q S D). **Tirer** : clic ou Espace maintenu, avec une légère aide à la visée. Les flèches roses au bord de l'écran indiquent les ennemis.
- **Première partie** : abattre dix chasseurs-graines, qui ripostent. Chaque chasseur abattu répare un peu la coque.
- **Gaïa** : au dixième, une plante colossale monte des nuages et referme ses pétales sur le musée. Son œil est son seul point faible, et seulement quand la paupière est ouverte.
  Elle est faite de trois modèles 3D détaillés (corps de racines, pétale carnassier, tentacule d'épines) animés par le code : le corps respire, ses veines luisent plus fort à chaque phase, les huit tentacules ondulent en continu (déformation dans le shader) et fouettent à chaque salve, les pétales frémissent, l'iris change de couleur et la pupille se contracte avant le rayon. Des versions allégées sont chargées en qualité basse.
  - Phase 1 : salves visées. Phase 2 : renforts et rayon balayant, annoncé par un trait fin. Phase 3 : graines chercheuses (on peut les abattre), rayon plus rapide.
- **Fin** : Gaïa ne meurt pas. Son œil s'apaise, elle rouvre ses pétales, rend le musée et refleurit, pendant que le récit explique qu'elle se défendait.
  Après la victoire, des arbres restent plantés sur la terrasse du musée.
- « Abandonner » ou « Retour au musée » remet tout en place. « Réessayer » reprend au boss s'il était déjà apparu.

Dans l'Observatoire, la fiche de « La première image d'un trou noir » propose aussi **« Mettre en marche le trou noir »** : toute la salle est aspirée en spirale, le visiteur avec, puis tout revient.
