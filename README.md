# Elite Plinko

Jeu de Plinko en HTML, CSS et JavaScript, sans dépendance ni compilation.

## Jouer

Ouvrir `index.html` dans un navigateur. L'ancienne adresse `Elite-Plinko.html` redirige vers cette même page.
Clique sur l'une des cinq entrées en haut du plateau ou utilise les touches **1 à 5**. Un booster chargé joue gratuitement une pièce depuis chaque entrée.

Les réglages réunissent le plateau, le risque, le modificateur et le son. Appliquer des réglages ne redémarre pas la partie. Les pièces se rechargent avec le temps, même quand la réserve est vide ; la pause manuelle suspend la recharge.

## Organisation

| Emplacement | Contenu |
| --- | --- |
| `index.html` | Interface et point d'entrée |
| `src/styles.css` | Mise en page, styles et animations |
| `src/game-config.js` | Cartes, barèmes, missions et boutique |
| `src/game.js` | État de la partie, collisions, rendu du plateau et boosters |
| `src/interface.js` | Commandes, réglages, boutique et affichage |
| `src/audio.js` | Musique, volume et sons d'impact |
| `assets/images/`, `assets/audio/` | Ressources utilisées par le jeu |
| `tests/game.test.cjs` | Tests de régression du jeu |

Les essais et l'ancien prototype restent dans `local-archive/` sur la machine d'origine. Ce dossier n'est pas publié.

Lancer les tests avec `node --test tests/game.test.cjs` (Node.js 18+).

## Pistes pour la suite

1. Sauvegarder la partie et les achats, puis créditer la recharge pendant l'absence.
2. Simuler les chutes pour équilibrer les gains par entrée et comparer les plateaux.
3. Ajouter un défi du jour sur un plateau et un barème imposés, sans encombrer l'écran de jeu.
