# Sudoku

Un Sudoku web élégant, rapide et complet, en JavaScript pur (aucune dépendance à l'exécution).
Pensé d'abord pour le téléphone, il fonctionne aussi au clavier sur PC, s'installe comme une application (PWA) et se joue hors ligne.
Disponible en **français** et en **anglais** (langue détectée automatiquement, sélecteur 🌐 en haut à droite, `?lang=en` ou `?lang=fr` dans l'URL).

## Fonctionnalités

**Jeu**
- 5 niveaux : Facile, Moyen, Difficile, Expert, Extrême. Chaque grille est **générée à la volée**, a une **solution unique garantie**, et son niveau est mesuré par les techniques humaines nécessaires pour la résoudre (pas seulement le nombre d'indices).
- Trois modes de saisie : **Stylo**, **Notes coin** (positionnelles, petite grille 3×3) et **Notes centre**.
- **Notes rapides** : remplit d'un geste toutes les notes positionnelles possibles.
- **Sélection multiple** : glisser sur la grille (souris ou doigt), ou sur PC Ctrl+clic, Maj+clic ou Maj+flèches pour choisir plusieurs cases, puis taper un chiffre pour basculer cette note dans toutes les cases vides d'un coup (ajoutée partout si une case ne l'a pas, retirée partout si toutes l'ont). La sélection reste en place pour enchaîner plusieurs chiffres, et Ctrl+Z annule le tout en une étape.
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

**Mode Apprentissage** (bouton « Apprendre » ou touche L)
- Après chaque coup, l'app détecte **toutes** les techniques applicables à la grille (26 techniques, des singletons aux chaînes AIC) et les affiche avec leur nombre d'occurrences.
- **Montre-moi** : touche une technique pour la voir dans ta grille en 3 étapes : *Motif* (cases et candidats colorés, unités surlignées), *Raisonnement* (explication dans la langue choisie, liens forts et faibles animés pour les ailes et chaînes), *Conséquence* (éliminations en rouge, chiffre à placer en vert) sans rien modifier. Puis *Appliquer* (annulable) ou *Occurrence suivante*.
- **Je cherche** : choisis une technique présente et sélectionne toi-même les cases du motif ; l'app vérifie, donne des indices progressifs, puis montre la conséquence.
- **Fiches de cours** pour chaque technique (principe, comment la repérer, pourquoi elle marche, astuce), suivi de **maîtrise** (étoiles) et **exercices ciblés** : une grille générée où la technique choisie est présente.
- Techniques : Dernière case libre, Singleton caché, Singleton nu, Pointage, Réduction ligne/bloc, Paire/Triplet/Quadruplet nus et cachés, X-Wing, Swordfish, Jellyfish, Gratte-ciel (Skyscraper), Cerf-volant (2-String Kite), XY-Wing, XYZ-Wing, W-Wing, Rectangle unique, Coloriage simple, Chaîne X, Chaîne XY, Coloriage 3D (3D Medusa), Chaîne AIC (Alternating Inference Chain), ALS-XZ (ensembles presque verrouillés).
- Sources de référence : [SudokuWiki](https://www.sudokuwiki.org/), [HoDoKu](https://hodoku.sourceforge.net/en/tech_sdp.php), [Sudopedia](https://sudopedia.sudocue.net/index.php/Solving_technique).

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
| Glisser / Ctrl+clic / Maj+clic | Sélectionner plusieurs cases |
| Maj + flèches | Étendre la sélection |
| Suppr / Retour / 0 | Effacer |
| N | Changer de mode (stylo → coin → centre) |
| F | Notes rapides |
| H | Indice |
| L | Mode Apprentissage |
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
Plus de 70 tests unitaires couvrent chacune des 26 techniques (déductions vérifiées contre la solution), la détection globale (< 100 ms), le solveur, l'unicité, le calibrage des 5 niveaux, la cohérence de chaque déduction logique avec la solution, les règles de jeu (erreurs, notes, annuler/rétablir, victoire, indices) et la sauvegarde.

## Publier (GitHub Pages)

L'application est 100 % statique et prête pour GitHub Pages :
Settings → Pages → *Deploy from a branch* → `main` / `/ (root)`.
Adresse : https://dargis.github.io/sudoku/

`npm run build` produit aussi `dist/sudoku.html`, une version **en un seul fichier** (tout est intégré) qu'on peut héberger n'importe où ou ouvrir directement.

## Architecture

```
index.html              Structure des écrans (accueil, jeu, éditeur)
manifest*.webmanifest   PWA (installation sur l'écran d'accueil), un par langue
locales/                Textes de l'interface : index.json + un JSON par langue (en, fr)
sw.js                   Service worker : fonctionnement hors ligne
src/
  engine/core.js        Géométrie de la grille, candidats, utilitaires
  engine/solver.js      Solveur exhaustif (masques de bits + MRV) : unicité
  engine/logic.js       Solveur « humain » : 26 techniques nommées, expliquées, toutes occurrences
  engine/generator.js   Génération calibrée par niveau, défi du jour, classement
  game/game.js          Modèle de partie (règles, notes, historique, indices)
  ui/board.js           Rendu de la grille et animations des cases
  ui/*.js               Icônes, sons/vibrations, confettis, stockage local
  i18n.js               Traduction : t(), pluriels, formats Intl, détection de la langue
  main.js               Contrôleur de l'interface
  worker.js             Génération en arrière-plan (interface toujours fluide)
  styles.css            Design, thèmes, animations
test/                   Tests unitaires (node --test)
tools/                  Génération des icônes, build en un seul fichier
```

## Adding a language

All visible text lives in `locales/`: one JSON file per language with hierarchical keys (`home.newGame`, `tech.xWing.name`, `lessons.xWing.idea`…). English (`en.json`) is the reference and the fallback.

1. **Copy** `locales/en.json` to `locales/<code>.json` (e.g. `es.json`) and translate the values. Keep the keys and the `{placeholders}` unchanged; plural values are objects (`{ "one": …, "other": … }`) and you may add any form your language needs (`few`, `many`…, as defined by `Intl.PluralRules`).
2. **Declare** it in `locales/index.json`: `{ "code": "es", "name": "Español", "dir": "ltr" }` (`"rtl"` for right-to-left scripts). Optionally add `manifest.es.webmanifest` and list the new files in `sw.js` (`ASSETS`) for offline use.
3. **Check** with `npm test`: the suite fails if a key is missing or extra, if placeholders differ from English, or if a value is empty. Then open `/?lang=es` to review the layout.

*En bref (FR)* : copier `locales/en.json` vers `locales/<code>.json` et traduire les valeurs (sans toucher aux clés ni aux `{paramètres}`), déclarer la langue dans `locales/index.json` (plus, au besoin, un manifeste et les fichiers dans `sw.js`), puis lancer `npm test`, qui vérifie la parité des clés et des paramètres, et ouvrir `/?lang=<code>`.

