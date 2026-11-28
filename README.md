# Elite Plinko

Jeu de Plinko en HTML, CSS et JavaScript, sans dépendance ni compilation.

## Jouer

Ouvrir `index.html` dans un navigateur. L'ancienne adresse `Elite-Plinko.html` redirige vers cette même page.
Clique sur l'une des cinq entrées en haut du plateau ou utilise les touches **1 à 5**. Un booster chargé joue gratuitement une pièce depuis chaque entrée.

Les réglages réunissent le plateau, le risque, le modificateur et le son. Appliquer des réglages ne redémarre pas la partie. Les pièces se rechargent avec le temps, même quand la réserve est vide ; la pause manuelle suspend la recharge.

## Plateaux et arcade

- **Casino Classic** et **Vortex** : les plateaux historiques.
- **La Forge** : quatre rampes en chicane et deux boosters décalés.
- **Prisme** : un grand cristal central et deux routes symétriques.
- **Pyramide** : une entrée et 12 tirages indépendants gauche/droite. Les 13 cases suivent une loi binomiale ; les gains en diamants sont indiqués au survol.
- **Tempo** : six tirs de précision. Le curseur accélère et la cible rétrécit.
- **Mémo** : reproduire une séquence de touches de plus en plus longue. Les touches **1 à 4** fonctionnent aussi au clavier.
- **Tour** : poser les étages lorsque les blocs sont alignés. Chaque dépassement est découpé ; une pose parfaite conserve la largeur. Cliquer sur la scène ou appuyer sur **Espace** pour poser.
- **Fusion** : combiner les groupes de tuiles identiques sur une grille 4 × 4. La gravité fait tomber les tuiles et remplit la grille. La partie s'arrête après 24 coups ou lorsqu'il n'y a plus de fusion possible.
- **Échappée** : viser la voie libre de chaque portique. La vitesse augmente ; les **flèches**, les touches **1 à 3** et les boutons changent de voie.
- **Voltige** : les pièces font remonter l'avion ; les bombes l'entraînent vers le sol. Cliquer ou utiliser la **flèche bas** pour piquer.
- **Fouilles** : dégager quatre trésors enfouis sur plusieurs cases d'une paroi de 10 × 7. La pioche enlève une couche sur une case (−1 de stabilité), le marteau frappe en croix (−3). Un trésor est récupéré quand toute son empreinte est dégagée ; à zéro, la paroi s'effondre.
- **Roulette et Dés** : parier avec des jetons fictifs séparés, sans aucun achat. Les probabilités et les retours, mise incluse, sont affichés sur les paris.

Les objectifs de maîtrise de chaque plateau et les records d'arcade sont enregistrés dans le navigateur. L'arcade utilise son propre score : elle ne coûte ni pièce ni diamant.

## Organisation

| Emplacement | Contenu |
| --- | --- |
| `index.html` | Interface et point d'entrée |
| `src/styles.css` | Mise en page, styles et animations |
| `src/game-config.js` | Cartes, barèmes, missions et boutique |
| `src/game.js` | État de la partie, collisions, rendu du plateau et boosters |
| `src/interface.js` | Commandes, réglages, boutique et affichage |
| `src/audio.js` | Musique, volume et sons d'impact |
| `src/arcade.js`, `src/arcade.css` | Salle d'arcade, Tempo et Mémo |
| `src/arcade-rules.js`, `src/arcade-extra.js` | Règles et commandes de Tour, Fusion et Échappée |
| `src/records.js` | Records d'arcade et maîtrise des plateaux |
| `assets/images/`, `assets/audio/` | Ressources utilisées par le jeu |
| `tests/` | Tests de régression du Plinko et de l'arcade |

Les essais et l'ancien prototype restent dans `local-archive/` sur la machine d'origine. Ce dossier n'est pas publié.

Lancer les tests avec `node --test` (Node.js 18+).

## Pistes pour la suite

1. Sauvegarder la partie et les achats, puis créditer la recharge pendant l'absence.
2. Utiliser les simulations de chute pour affiner l'équilibrage des gains par entrée.
3. Ajouter un défi du jour sur un plateau et un barème imposés, sans encombrer l'écran de jeu.
