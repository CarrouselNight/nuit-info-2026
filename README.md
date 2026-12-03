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
```

- `src/main.js` : la galerie 3D, l'éclairage, la visite et les niveaux de qualité
- `src/exhibits.js` : la liste des œuvres (nom, année, texte, emplacement)
- `public/models/` : les modèles 3D compressés (GLB)
- `public/textures/` : les textures des matériaux (Poly Haven, CC0)

Dans le musée : glisser pour regarder, ZQSD ou flèches pour se déplacer, clic sur le sol ou sur une œuvre.
Le bouton « Œuvres » ouvre la liste, utilisable au clavier.
