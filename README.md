# SuperSpot 📸🏎️

Un jeu de photographe de supercars façon GeoGuessr : tu te balades dans les vraies rues
(Google Street View) des quartiers les plus chics du monde : Monaco, Londres, Dubaï,
Beverly Hills, Saint-Tropez… Tu as **10 clichés**, tu en gardes **3**, tu les retouches,
puis tu défies un adversaire en **1 vs 1**.

## Jouer

1. Ouvre `index.html` dans un navigateur (ou sur GitHub Pages, voir plus bas).
2. Entre ton pseudo et ta clé API Google Maps, choisis une destination, puis clique sur **Prendre l'appareil**.
3. Déplace-toi en cliquant sur la route ou avec les flèches. Zoome avec la molette ou **− / +**.
4. **Clic droit** sur la rue pour viser, puis **clic droit** pour prendre la photo.
   **Clic gauche** sur la rue ou **Échap** pour annuler la visée. Le bouton blanc reste disponible.
5. **Voyager** pour changer de ville à tout moment.
6. À la fin : choisis 3 photos, retouche-les (styles, réglages, bandes cinéma, légende),
   puis télécharge-les.

**Sans clé ?** Ajoute `?demo` à l'adresse (`index.html?demo`) pour tester le jeu avec des rues simulées.

## CarDex et progression

Chaque voiture reconnue par Gemini dans une photo que tu **gardes** rejoint ton **CarDex** (bouton sur l'accueil) :
347 modèles classés par rareté (commune, courante, peu commune, rare, épique, légendaire, mythique). Une première découverte rapporte de l'XP selon sa rareté,
les parties terminées, les nouvelles destinations et les duels aussi. Ta progression reste dans ton navigateur ;
exporte-la depuis le CarDex pour la garder. Le suivi du développement est dans [docs/SUIVI.md](docs/SUIVI.md).

## Duel en direct (1 vs 1)

Vous jouez **en même temps**, chacun sur son PC.

1. **Toi** : clique sur **⚔️ Duel en direct**, puis **Créer une salle**. Envoie le code à 5 lettres
   (ou le lien d'invitation) à ton adversaire.
2. **Ton adversaire** : il clique sur **⚔️ Duel en direct**, tape le code, puis **Rejoindre**
   (ou il ouvre simplement le lien d'invitation).
3. Quand il apparaît dans la salle, choisis la destination et clique sur **Lancer la partie**.
   Vous partez **exactement du même endroit**.
4. **5 minutes chrono** pour photographier, choisir et retoucher tes 3 photos. En haut de l'écran,
   tu vois le temps restant et ce que fait ton adversaire (nombre de photos, étape).
   À la fin du temps, tes photos sont envoyées automatiquement.
5. Chacun note les 3 photos de l'autre sur 10, puis le résultat de la manche s'affiche chez les deux.
6. Le duel se joue en **3 manches**, toutes dans la même ville (chaque manche part d'une nouvelle rue).
   L'hôte lance la manche suivante. Le plus haut total sur les 3 manches (sur 90) gagne.

Si un joueur quitte la partie par erreur (onglet fermé, page rechargée…), il clique à nouveau sur
**⚔️ Duel en direct** puis **Revenir dans la partie** (ou retape le même code) : il retrouve la manche en cours,
avec le temps qu'il reste. Les photos déjà envoyées sont conservées ; celles prises mais pas encore envoyées sont perdues.

Les deux navigateurs se connectent directement grâce à [PeerJS](https://peerjs.com). Si la box internet bloque
cette connexion, le jeu passe automatiquement par le relais gratuit [ntfy.sh](https://ntfy.sh) (limité à 250 messages par jour
et par connexion internet, soit plusieurs parties).
Chaque joueur a besoin d'une clé API (la même peut être partagée en privé, ou chacun la sienne).

## SuperSpot Monuments (deuxième jeu)

À l'ouverture du site, un écran **Choisis ton jeu** propose SuperSpot ou **SuperSpot Monuments** (`monuments.html`).
Le bouton **🏛 Jeux** de l'accueil de SuperSpot rouvre ce choix.

- Tu apparais dans une ville, un monument est tiré au sort (31 monuments) : tu lis un petit bout de son histoire et un premier indice.
- Il faut le **photographier le plus vite possible** (bouton blanc ou **Espace**) : la photo compte si tu es assez près et que le monument est dans le cadre.
- Indices au fil du temps (1 min, 2 min…) : nouvel indice, distance à vol d'oiseau, flèche sur la boussole, puis zone sur la carte.
  **Indice maintenant** en débloque un tout de suite (−250 points en solo).
- **Solo** : chrono et points, records par monument. **Duel en direct** : même monument et même départ pour les deux, en 1, 3 ou 5 manches ;
  le premier qui le photographie gagne la manche, et les indices arrivent **chez les deux joueurs en même temps** (un indice demandé par l'un arrive aussi chez l'autre).
  F5 en pleine partie : on revient dans la manche en cours.
- Même clé Google Maps, même pseudo et même langue que SuperSpot. Histoires et indices en français et en anglais (anglais pour les autres langues).
- Code : `monuments/` (core.js : règles sans DOM, data.js : monuments, net.js : duel PeerJS + relais ntfy.sh, game.js, i18n/). Tests : `node tests/monuments.test.js`.
  Pour tester un duel seul : `monuments.html?localnet` dans deux onglets du même navigateur.

## Obtenir une clé API Google

1. Va sur <https://console.cloud.google.com/> et crée un projet.
2. Dans « API et services → Bibliothèque », active **Maps JavaScript API** et **Street View Static API**.
3. Dans « Identifiants », crée une **clé API** et limite-la à ces 2 API.
4. Google demande une carte bancaire. Avec l'essai gratuit, rien n'est prélevé tant que tu ne cliques pas sur « Mettre à niveau ».

⚠️ La clé est visible par n'importe qui dans le navigateur (c'est normal pour Google Maps).
**Restreins-la** : « Restrictions relatives aux applications → Sites web », et ajoute
`https://TON-PSEUDO.github.io/*` au moment de la mise en ligne.
Ne mets jamais la clé directement dans le code que tu publies sur GitHub : le jeu la demande à l'écran
et la garde seulement dans ton navigateur.

## Mettre sur GitHub Pages

1. Crée un dépôt sur GitHub (par ex. `superspot`) et envoie-y ces fichiers :
   `index.html`, `style.css`, `game.js`, `data.js`, `README.md`.
2. Dans le dépôt : **Settings → Pages → Source : Deploy from a branch**, branche `main`, dossier `/ (root)`.
3. Ton jeu sera en ligne sur `https://TON-PSEUDO.github.io/superspot/`.

## Personnaliser

Dans `data.js`, la liste `SPOTS` contient les villes : ajoute les tiennes (nom, lieu, coordonnées GPS).

## Fichiers

- `index.html` : les écrans (accueil, jeu, planche contact, chambre noire, duel, verdict)
- `style.css` : le design
- `game.js` : la logique (Street View, prise de vue, retouche, défi 1 vs 1)
- `data.js` : les villes
