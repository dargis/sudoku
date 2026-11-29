# Sudoku

Un Sudoku web élégant, rapide et complet, en JavaScript pur (aucune dépendance à l'exécution).
Pensé d'abord pour le téléphone, il fonctionne aussi au clavier sur PC, s'installe comme une application (PWA) et se joue hors ligne.

## Fonctionnalités

**Jeu**
- 5 niveaux : Facile, Moyen, Difficile, Expert, Extrême. Chaque grille est **générée à la volée**, a une **solution unique garantie**, et son niveau est mesuré par les techniques humaines nécessaires pour la résoudre (pas seulement le nombre d'indices).
- Trois modes de saisie : **Stylo**, **Notes coin** (positionnelles, petite grille 3×3) et **Notes centre**.
- **Notes rapides** : remplit d'un geste toutes les notes positionnelles possibles.
- Retrait automatique des notes quand un chiffre est posé.
- **Limite de 3 erreurs** avec compteur visible ; à la troisième, la partie s'arrête avec le choix : seconde chance, recommencer la grille ou nouvelle grille. (Désactivable : « mode zen ».)
- **Pause** : le chrono s'arrête et la grille est masquée. Pause automatique quand l'app passe en arrière-plan.
- **Sauvegarde automatique** : on ferme, on revient, la partie reprend exactement où elle était (historique compris).
- Annuler / rétablir illimités, gomme, recommencer la grille.
- **Indices expliqués** : l'app nomme la technique (singleton caché, paire nue, pointage, X-Wing, XY-Wing, Swordfish…), surligne les cases concernées, explique le raisonnement, puis propose de placer le chiffre ou d'appliquer les éliminations aux notes. Elle signale aussi un chiffre erroné ou une note qui exclut la bonne réponse.
- Surlignage ligne/colonne/bloc, chiffres identiques, notes du chiffre choisi ; compteur des chiffres restants sur le pavé.
- Saisie « chiffre d'abord » (optionnelle) : choisir un chiffre puis toucher les cases.
- **Défi du jour** : la même grille pour tout le monde à une date donnée, avec série de jours consécutifs.
- **Statistiques** par niveau : parties, victoires, taux, meilleur temps, temps moyen, parties sans erreur, séries.

**Éditeur de grille**
- Saisir à la main une grille existante (journal, livre…) ou la coller (81 caractères, `0` ou `.` pour les cases vides).
- Validation : conflits, aucune solution, solutions multiples, moins de 17 indices ; sinon niveau estimé et techniques requises.
- Voir la solution, puis **jouer la grille** avec toutes les fonctions du jeu.
- Partage d'une grille par lien (`?g=` suivi des 81 chiffres).

**Expérience**
- Thèmes clair, sombre, contraste élevé (ou automatique).
- Micro-animations : sélection, pose, secousse d'erreur, vague à chaque ligne/colonne/bloc complété, cascade et confettis de victoire. Respect du réglage « réduire les animations ».
- Sons musicaux synthétisés (optionnels) et vibrations sur les appareils compatibles.
- Accessibilité : grille annoncée aux lecteurs d'écran, navigation complète au clavier, cibles tactiles larges.

### Raccourcis clavier
| Touche | Action |
|---|---|
| 1 à 9 | Poser un chiffre (ou une note selon le mode) |
| Maj + chiffre | Note coin |
| Alt + chiffre | Note centre |
| Flèches | Se déplacer |
| Suppr / Retour / 0 | Effacer |
| N | Changer de mode (stylo → coin → centre) |
| F | Notes rapides |
| H | Indice |
| Ctrl+Z / Ctrl+Y | Annuler / rétablir |
| Espace ou P | Pause |
| Échap | Fermer / désélectionner |

## Lancer en local

Aucune compilation n'est nécessaire : ce sont des fichiers statiques.

```bash
cd C:\Dev\Sudoku
npx http-server -c-1 -p 8080 .
# ou : python -m http.server 8080
```
Puis ouvrir http://localhost:8080 . (Ouvrir `index.html` en double-cliquant ne suffit pas : les modules JavaScript exigent un serveur.)

Pour jouer depuis le téléphone sur le même Wi-Fi : http://ADRESSE-IP-DU-PC:8080 .

## Tests

```bash
npm install
npm test
```
27 tests unitaires couvrent le solveur, l'unicité, le calibrage des 5 niveaux, la cohérence de chaque déduction logique avec la solution, les règles de jeu (erreurs, notes, annuler/rétablir, victoire, indices) et la sauvegarde.

## Publier (GitHub Pages)

L'application est 100 % statique et prête pour GitHub Pages :
Settings → Pages → *Deploy from a branch* → `main` / `/ (root)`.
L'adresse sera `https://dargis.github.io/sudoku/`. (Pages sur un dépôt privé demande un compte GitHub payant ; sur un dépôt public c'est gratuit.)

`npm run build` produit aussi `dist/sudoku.html`, une version **en un seul fichier** (tout est intégré) qu'on peut héberger n'importe où ou ouvrir directement.

## Architecture

```
index.html              Structure des écrans (accueil, jeu, éditeur)
manifest.webmanifest    PWA (installation sur l'écran d'accueil)
sw.js                   Service worker : fonctionnement hors ligne
src/
  engine/core.js        Géométrie de la grille, candidats, utilitaires
  engine/solver.js      Solveur exhaustif (masques de bits + MRV) : unicité
  engine/logic.js       Solveur « humain » : 14 techniques nommées et expliquées
  engine/generator.js   Génération calibrée par niveau, défi du jour, classement
  game/game.js          Modèle de partie (règles, notes, historique, indices)
  ui/board.js           Rendu de la grille et animations des cases
  ui/*.js               Icônes, sons/vibrations, confettis, stockage local
  main.js               Contrôleur de l'interface
  worker.js             Génération en arrière-plan (interface toujours fluide)
  styles.css            Design, thèmes, animations
test/                   Tests unitaires (node --test)
tools/                  Génération des icônes, build en un seul fichier
```
