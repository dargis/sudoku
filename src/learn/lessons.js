// Fiches de cours des techniques (mode Apprentissage).
// Sources de référence : SudokuWiki.org (A. Stuart), HoDoKu (B. Hobiger), Sudopedia.
export const LEVEL_NAMES = ['', 'Débutant', 'Intermédiaire', 'Avancé', 'Expert'];

export const LESSONS = {
  fullHouse: {
    idea: 'Une ligne, une colonne ou un bloc n’a plus qu’une seule case vide.',
    spot: 'Cherche une unité avec 8 chiffres déjà posés.',
    why: 'Chaque unité contient les chiffres 1 à 9 une seule fois : le chiffre manquant va dans la case libre.',
    tip: 'C’est la première chose à regarder après chaque coup : un chiffre en entraîne souvent un autre.',
  },
  hiddenSingle: {
    idea: 'Dans une unité, un chiffre n’a plus qu’une seule place possible, même si cette case a d’autres candidats.',
    spot: 'Choisis un chiffre (ex. 7) et un bloc sans 7. Barre mentalement les lignes et colonnes qui contiennent déjà un 7 : s’il ne reste qu’une case, c’est la bonne.',
    why: 'L’unité doit contenir ce chiffre et toutes les autres cases le « voient » déjà ailleurs.',
    tip: 'Le surlignage des chiffres identiques (touche un chiffre posé) rend cette recherche immédiate.',
  },
  nakedSingle: {
    idea: 'Une case n’a plus qu’un seul candidat possible.',
    spot: 'Pour une case, regarde sa ligne, sa colonne et son bloc : si 8 chiffres différents y sont, le 9e est le bon.',
    why: 'Tous les autres chiffres créeraient un doublon.',
    tip: 'Avec les notes rapides, ce sont les cases qui ne montrent qu’une seule note.',
  },
  pointing: {
    idea: 'Dans un bloc, toutes les places possibles d’un chiffre sont sur une même ligne (ou colonne). Ce chiffre « pointe » hors du bloc.',
    spot: 'Pour un chiffre dans un bloc, regarde si ses candidats tiennent sur une seule ligne ou colonne.',
    why: 'Le chiffre du bloc sera sur cette ligne ; la ligne ne peut pas avoir un second exemplaire ailleurs.',
    tip: 'En anglais : Pointing Pair ou Pointing Triple. C’est l’élimination la plus fréquente après les singletons.',
  },
  claiming: {
    idea: 'L’inverse du pointage : dans une ligne (ou colonne), toutes les places d’un chiffre sont dans un même bloc.',
    spot: 'Pour un chiffre dans une ligne, vérifie si ses candidats tombent tous dans le même bloc.',
    why: 'Ce bloc recevra le chiffre de la ligne ; ses autres cases ne peuvent donc pas l’avoir.',
    tip: 'Aussi appelé Box/Line Reduction ou « revendication ».',
  },
  nakedPair: {
    idea: 'Deux cases d’une même unité ont exactement les deux mêmes candidats, par exemple {3,8}.',
    spot: 'Repère deux cases avec deux notes identiques dans la même ligne, colonne ou bloc.',
    why: 'L’une sera 3, l’autre 8. Aucune autre case de l’unité ne peut donc contenir 3 ou 8 : on les retire partout ailleurs dans l’unité.',
    tip: 'C’est la règle « deux fois les mêmes chiffres dans deux cases » : on parle de paire NUE. La paire CACHÉE est son miroir.',
  },
  hiddenPair: {
    idea: 'Dans une unité, deux chiffres n’ont que les deux mêmes cases possibles, cachés parmi d’autres candidats.',
    spot: 'Pour chaque chiffre, compte ses places dans l’unité. Si deux chiffres n’ont que les deux mêmes cases, c’est une paire cachée.',
    why: 'Ces deux cases seront occupées par ces deux chiffres : leurs autres candidats sont faux et on les retire (des deux cases seulement).',
    tip: 'Différence avec la paire nue : la paire nue nettoie le RESTE de l’unité, la paire cachée nettoie les DEUX cases elles-mêmes.',
  },
  nakedTriple: {
    idea: 'Trois cases d’une unité dont les candidats, réunis, ne forment que trois chiffres. Chaque case n’a pas besoin des trois.',
    spot: 'Exemple : {2,5}, {5,9}, {2,9} dans une même ligne.',
    why: 'Ces trois cases se partagent ces trois chiffres : on les retire du reste de l’unité.',
    tip: 'Plus difficile à voir que la paire, car aucune case ne montre forcément les trois chiffres.',
  },
  hiddenTriple: {
    idea: 'Trois chiffres qui n’ont de place que dans les trois mêmes cases d’une unité.',
    spot: 'Compte les places de chaque chiffre manquant de l’unité ; cherche trois chiffres limités aux mêmes trois cases.',
    why: 'Ces trois cases leur sont réservées : tous leurs autres candidats disparaissent.',
    tip: 'Assez rare et difficile à voir à l’œil nu : l’outil Apprentissage le trouve pour toi.',
  },
  xWing: {
    idea: 'Un chiffre n’a que deux places dans deux lignes, et ces places sont dans les deux mêmes colonnes (un rectangle).',
    spot: 'Pour un chiffre, cherche deux lignes où il n’apparaît que deux fois, alignées aux quatre coins d’un rectangle.',
    why: 'Les deux lignes mettront leur chiffre sur des coins opposés : les deux colonnes ont donc déjà leur exemplaire. On retire le chiffre du reste de ces colonnes.',
    tip: 'Fonctionne aussi en tournant de 90° (colonnes → lignes).',
  },
  skyscraper: {
    idea: 'Deux lignes avec seulement deux places pour un chiffre ; d’un côté elles sont alignées (le pied), de l’autre non (les sommets).',
    spot: 'Comme un X-Wing « cassé » : un côté du rectangle est décalé.',
    why: 'Les deux pieds ne peuvent pas être tous deux le chiffre, donc au moins un sommet l’est. Toute case qui voit les deux sommets perd ce chiffre.',
    tip: 'Fait partie des « motifs à un chiffre » avec le cerf-volant.',
  },
  twoStringKite: {
    idea: 'Une ligne et une colonne n’ont chacune que deux places pour un chiffre, et une extrémité de chacune se trouve dans le même bloc.',
    spot: 'Les deux « ficelles » (ligne et colonne) se rejoignent dans un bloc ; leurs autres bouts forment la queue du cerf-volant.',
    why: 'Les deux bouts dans le bloc ne peuvent pas être tous deux le chiffre, donc l’un des deux autres bouts l’est. La case qui voit ces deux bouts perd le chiffre.',
    tip: 'Très élégant une fois qu’on l’a vu une fois.',
  },
  xyWing: {
    idea: 'Trois cases à deux candidats : un pivot {A,B} qui voit deux ailes {A,C} et {B,C}.',
    spot: 'Cherche une case {A,B}, puis deux cases qu’elle voit, chacune partageant un chiffre avec elle et un troisième chiffre C en commun.',
    why: 'Quel que soit le pivot, une aile vaut C. Les cases qui voient les deux ailes ne peuvent pas être C.',
    tip: 'Aussi appelé Y-Wing.',
  },
  nakedQuad: {
    idea: 'Quatre cases d’une unité dont les candidats réunis ne forment que quatre chiffres.',
    spot: 'Même principe que la paire et le triplet nus, avec quatre cases.',
    why: 'Les quatre chiffres sont réservés à ces quatre cases : on les retire du reste de l’unité.',
    tip: 'Rare. Quand une unité a beaucoup de cases vides, pense au quadruplet caché complémentaire.',
  },
  hiddenQuad: {
    idea: 'Quatre chiffres limités aux quatre mêmes cases d’une unité.',
    spot: 'Très difficile à voir à l’œil : on s’aide du décompte des places de chaque chiffre.',
    why: 'Ces cases sont réservées à ces quatre chiffres : leurs autres candidats tombent.',
    tip: 'Un quadruplet caché correspond souvent à un sous-ensemble nu dans les cases restantes.',
  },
  swordfish: {
    idea: 'Un X-Wing à trois lignes : dans trois lignes, un chiffre n’est possible que dans trois colonnes.',
    spot: 'Pour un chiffre, cherche trois lignes avec 2 ou 3 places chacune, toutes dans les trois mêmes colonnes.',
    why: 'Les trois lignes placeront leur chiffre dans ces trois colonnes, une par colonne : les colonnes perdent le chiffre partout ailleurs.',
    tip: 'Espadon en français. Il existe aussi en version colonnes.',
  },
  wWing: {
    idea: 'Deux cases identiques {A,B} qui ne se voient pas, reliées par un lien fort sur A (une unité où A n’a que deux places, chacune voyant une des cases).',
    spot: 'Repère deux cases bivaleurs identiques éloignées, puis un chiffre en paire conjuguée qui « fait le pont ».',
    why: 'Les deux cases ne peuvent pas valoir A toutes les deux (le pont l’interdit), donc l’une vaut B. On retire B des cases qui voient les deux.',
    tip: 'Plus rare que le XY-Wing mais redoutable.',
  },
  uniqueRectangle: {
    idea: 'Quatre cases en rectangle sur deux blocs, où trois cases n’ont que {A,B} et la quatrième a {A,B} plus d’autres.',
    spot: 'Cherche trois coins identiques à deux candidats.',
    why: 'Si le 4e coin était A ou B, on pourrait échanger A et B : la grille aurait deux solutions. Un vrai Sudoku n’en a qu’une, donc on retire A et B du 4e coin.',
    tip: 'Valable seulement pour une grille à solution unique (c’est garanti ici).',
  },
  xyzWing: {
    idea: 'Comme un XY-Wing, mais le pivot a trois candidats {A,B,C} et les ailes {A,C} et {B,C}.',
    spot: 'Les ailes sont vues par le pivot ; le chiffre commun C est la cible.',
    why: 'Une des trois cases sera C. Seules les cases qui voient les trois (en pratique dans le bloc du pivot) perdent C.',
    tip: 'La zone d’élimination est plus petite qu’au XY-Wing.',
  },
  simpleColoring: {
    idea: 'On relie les paires conjuguées d’un chiffre (unités où il n’a que deux places) et on colore en alternance.',
    spot: 'Choisis un chiffre et suis les chaînes de paires conjuguées en alternant deux couleurs.',
    why: 'Une couleur entière est vraie, l’autre fausse. Si deux cases de même couleur se voient, cette couleur est fausse. Une case qui voit les deux couleurs perd le chiffre.',
    tip: 'Prends un crayon de couleur sur papier : c’est la technique qui rend les grilles « impossibles » abordables.',
  },
  jellyfish: {
    idea: 'Le grand frère du Swordfish : quatre lignes où un chiffre n’est possible que dans quatre colonnes.',
    spot: 'Rarement visible à l’œil nu ; repère des chiffres très contraints.',
    why: 'Les quatre lignes remplissent les quatre colonnes : le chiffre disparaît du reste de ces colonnes.',
    tip: 'Méduse en français.',
  },
  xChain: {
    idea: 'Une chaîne sur un seul chiffre, qui alterne liens forts (deux seules places dans une unité) et liens faibles (deux cases qui se voient).',
    spot: 'Pars d’une paire conjuguée et saute de lien fort en lien faible ; la chaîne doit commencer et finir par un lien fort.',
    why: 'L’une des deux extrémités vaut forcément le chiffre : les cases qui voient les deux bouts le perdent.',
    tip: 'Le Gratte-ciel et le Cerf-volant sont des chaînes X de trois liens.',
  },
};
