# Suivi du développement de Superspot

Fichier de reprise pour une nouvelle session. Il est mis à jour à chaque étape.
Statuts : **À faire** · **En cours** · **Implémentée** · **Testée** · **Bloquée** · **Backend** (nécessite un serveur) · **CGU** (conditions Google à vérifier).

## 1. Audit (2026-12-10)

**Architecture** : site statique sans build ni dépendance npm, servi par GitHub Pages.

| Fichier | Rôle |
|---|---|
| `index.html` | Tous les écrans (accueil, jeu, sélection, retouche, résultats, duel, CarDex) et les fenêtres. Charge les scripts avec `?v=N` (cache Pages 10 min). |
| `data.js` | 56 destinations (`SPOTS`), données de démo. |
| `game.js` | Moteur du jeu (~3 500 lignes) : Street View, viseur, pellicule, retouche, reconnaissance IA, Open World, duel PeerJS. |
| `cars.js` | **Nouveau** : catalogue du CarDex (données seules). |
| `progress.js` | **Nouveau** : règles de progression sans DOM (raretés, XP, niveaux, doublons, sauvegarde). Testé avec Node. |
| `cardex-ui.js` | **Nouveau** : écran CarDex, bandeau profil, animations de découverte. |
| `style.css` | Styles, DA tuning néon. |
| `tests/progress.test.js` | **Nouveau** : tests unitaires (`node tests/progress.test.js`). |

**Services externes** (appelés depuis le navigateur avec les clés du joueur, jamais stockées dans le dépôt) :
Maps JavaScript API (Street View, Geocoder, Places Autocomplete New), Street View Static API (photos HD),
Gemini (AI Studio, clé séparée gratuite) pour l'identification et la cote, Cloud Vision en secours, Photon/OSM pour les suggestions de secours, flagcdn pour les drapeaux.

**Multijoueur** : PeerJS (WebRTC) avec repli sur le relais ntfy.sh ; l'hôte fait autorité (départ, manches). Reprise après F5 via `localStorage superspot.duel`.

**Sauvegardes locales** (`localStorage`) : `superspot.solo` (partie en cours), `superspot.duel`, `superspot.lastWorld`, `superspot.shutterSound`, clés API, et désormais `superspot.profile` (profil versionné, `v: 1`).

**Points de vigilance relevés**
- `game.js` est très long : les nouvelles fonctions vont dans des fichiers séparés.
- Aucune vérification « serveur » : toute statistique locale est modifiable par son propriétaire. Elles ne doivent pas servir à des classements publics (Phase 4, **Backend**).
- Pas encore vérifié sur vrai téléphone : correctif « voiture délavée » (PR 39), focale réelle (PR 31), duel Open World (PR 44).
- Quotas : la clé Gemini gratuite a des limites par minute et par jour ; Places, Geocoding et Static sont facturés au-delà du crédit mensuel Google.

## 2. Contraintes réglementaires (à vérifier avant les fonctions concernées)

- Les conditions Google Maps Platform (version EEE pour la France : <https://cloud.google.com/terms/maps-platform/eea/maps-service-terms>) encadrent la mise en cache et la conservation du contenu Street View. **Le CarDex ne conserve aucune image** : seulement des métadonnées (modèle, date, ville, identifiant de panorama, coordonnées) et un lien vers Google Maps. Statut : **CGU**, à confirmer pour la conservation des identifiants de panorama et des coordonnées.
- L'envoi des photos Street View à Gemini et Cloud Vision pour analyse existait déjà avant la V2. Statut : **CGU**, à vérifier.
- Les fiches techniques (puissance, couple, etc.) restent vides tant qu'une source vérifiée n'est pas choisie. Aucune donnée inventée.
- Photos des modèles du CarDex : chargées depuis Wikipédia (API pageimages, qui ne renvoie que des images sous licence libre), affichées sans copie dans le dépôt, avec auteur et licence Wikimedia Commons sur la fiche. Silhouette vectorielle maison en attendant ou si aucune photo n'est trouvée. La recherche peut tomber sur une génération voisine du modèle : titres corrigés dans `WIKI` (cars.js).

## 3. État des fonctionnalités

### Existantes (à préserver)
| Fonction | Statut |
|---|---|
| Solo, contre la montre, Open World, duel en direct (notes / plus chères), reprise F5 | Testée (régression `full.js`) |
| Open World dans le duel | Testée en simulation, pas en vrai duel |
| Reconnaissance Gemini + Vision, cote | Testée par l'utilisateur |

### Phase 1 : V2.0 Collection
| Fonction | Statut | Notes |
|---|---|---|
| Catalogue (347 modèles, 65 marques, 14 catégories) | Implémentée, testée | `cars.js`. « Commune » = voitures du quotidien (Clio, 206, C3…), « Courante » = sportives et premium répandues. La Centrale n'a pas d'API publique et son scraping est exclu : la liste vient des modèles les plus vendus en France, puis dans les 22 autres pays des destinations du jeu. |
| Normalisation et alias | Implémentée, testée | Le plus long alias gagne ; un code de génération exact (964, R34…) est prioritaire ; années incompatibles écartées ; égalité = pas de découverte (jamais une version rare par défaut). |
| Raretés (6 niveaux) | Implémentée, testée | Réglages dans `PROGRESS.CONFIG.rarity`. Ajustement communautaire : **Backend**. |
| XP, niveaux 1 à 100, titres | Implémentée, testée | Courbe `40 × (L−1)^1.6`. |
| Profil sauvegardé, versionné, migration | Implémentée, testée | `superspot.profile`. Copie de secours en cas de fichier illisible. |
| Export / import de la sauvegarde | Implémentée, testée (unitaire) | Boutons en bas du CarDex. |
| Doublons | Implémentée, testée | Même panorama ou moins de 30 m = même voiture. Photo déjà récompensée = ignorée (anti-F5). |
| Anti-abus | Implémentée, testée | Rien en mode démo ; identification incertaine (< 0,5) ou Cloud Vision seul = pas de découverte ; récompenses de partie et de duel une seule fois. |
| Écran CarDex (grille, filtres, tri, recherche, favoris, fiche, progression par rareté / marque / pays / catégorie) | Implémentée, testée (390 px et 1400 px) | |
| Animation de découverte par rareté | Implémentée | Rayons et particules pour Légendaire et Mythique ; touche pour passer ; `prefers-reduced-motion` respecté. Son : **À faire**. |
| Voitures hors catalogue | Implémentée | Liste « Autres voitures repérées », 5 XP la première fois. |
| Trophées (25, bronze à platine, 2 secrets) | Implémentée, testée | Onglet « Trophées » du CarDex, animation au déblocage, XP par palier. Seulement des objectifs réellement mesurés. Vitesse (« supercar en moins de 10 s ») : **À faire**. |
| Statistiques détaillées | En cours | Clichés, parties, destinations, Open World, duels, série de victoires, adversaires ; à étendre. |
| Correction manuelle d'une identification | À faire | Sans récompense compétitive. |

### Phase 2 : V2.1 Gameplay
| Fonction | Statut | Notes |
|---|---|---|
| Jury IA (note /100, 5 critères, commentaire, conseil) | Implémentée, testée (Gemini simulé) | `jury.js`. Photo retouchée notée sous chaque résultat. « Intérêt et rareté » pris dans le CarDex quand le modèle est reconnu (identique pour tous), sinon estimé par l'IA. Réponse validée et bornée. Appels en file (un à la fois), une seule note par photo. |
| Records et XP photo | Implémentée, testée | Record perso, meilleure note par modèle, +10 XP dès 80/100, +25 XP dès 90/100. Trophées : Devant le jury, Le bon angle, Perfectionniste, L'œil du photographe. |
| Règle de duel « Jury IA » | Implémentée, testée (Gemini simulé) | Choix de l'hôte dans le salon. Chaque joueur fait noter ses 3 photos avant l'envoi (même modèle, même barème), total /300 par manche. Limite : la note est calculée sur l'appareil du joueur, donc non vérifiable ; acceptable entre amis, à rendre autoritaire côté serveur pour un mode classé (**Backend**). |
| Car Bingo solo (7 grilles, 3×3 ou 4×4, 1 ligne / 2 lignes / grille complète / maximum de cases, 3 à 10 min) | Implémentée, testée (Gemini simulé) | `modes.js` (règles pures, `node tests/modes.test.js`) et `modes-ui.js`. Gemini renvoie en plus la couleur et la carrosserie. Une photo remplit toutes les cases qu'elle valide. Reprise après F5. XP : 5 par case, +40 Bingo, +100 carton plein ; 3 trophées. Pas en mode démo (il faut la reconnaissance). Multijoueur : **À faire**. |
| Wanted solo (Facile, Normal, Expert) | Implémentée, testée (Gemini simulé) | Cibles choisies pour être réalisables, avec destinations conseillées (`WANTED` dans `modes.js`). Facile : marque ou type, destination imposée, tous les indices, 5 min. Normal : modèle (toutes versions), un indice, destination au choix, 5 min. Expert : modèle rare, aucun indice, 3 min. Première photo reconnue qui correspond = cible trouvée (chrono arrêté, photo présélectionnée). XP 30/75/200 ; 3 trophées. Multijoueur : **À faire**. |
| Missions quotidiennes (3) et hebdomadaires (3) | Implémentée, testée | Tirées au sort à partir de la date : les mêmes pour tous les joueurs. Renouvelées à minuit (heure locale) et le lundi. 16 modèles de missions du jour, 9 de la semaine (marques, pays, couleurs, découvertes, valeur, jury, destinations, contre la montre, Bingo, Wanted, duels). Seules les photos gardées et reconnues comptent ; chaque photo, partie ou duel ne compte qu'une fois. XP versée à l'accomplissement. Bandeau sur l'accueil et onglet « Missions » du CarDex. 2 trophées. |
| Collections thématiques (22) | Implémentée, testée | `COLLECTIONS` dans `modes.js` : Tour de France, Muscle cars, Icônes italiennes, JDM, James Bond, BMW M, Porsche 911, Lamborghini V12, Ferrari, Sainte Trinité, électriques, supercars par décennie, millionnaires… Une découverte compte pour toutes les collections où elle a sa place. XP 100 à 1 500 à l'achèvement, animation, onglet « Collections » du CarDex (clic = fiche du modèle). 2 trophées. |
| Défi du jour (local) | Implémentée, testée (Gemini simulé) | Tiré de la date (`dailyChallenge` dans `modes.js`) : même destination, même point et même orientation de départ, même thème et même durée (3 à 5 min) pour tous. Score = 3 photos gardées : points selon la rareté (10 à 400), ×2 si la voiture colle au thème, un modèle compté une fois. Une tentative officielle par jour (lancée = comptée), rejouable en entraînement. Record, série de jours, XP (20 + score/10, max 200), 2 trophées. Classement entre joueurs : **Backend**. |
| Règle de duel « Rarity Battle » | Implémentée, testée (Gemini simulé) | Points selon la rareté du CarDex des 3 photos gardées (mêmes points que le défi du jour), un modèle compté une fois par manche. Identique pour les deux joueurs. |
| Car Bingo et Wanted en duel | Implémentée, testée (faux adversaire) | Règles du salon. Même grille Classique 3×3 (graine = code du salon + manche) ; score = 10/case + 30/ligne. Wanted : même cible, choisie parmi celles qui ont du sens dans la ville du duel ; score = 100 + 1 par seconde restante. La manche va jusqu'au chrono. Après F5 en duel, la grille ou la cible repart de zéro. |
| Contrats | Implémentée, testée | Bandeau « Contrats » de l'accueil : 3 offres de clients fictifs tous les 3 jours (mêmes pour tous) : commande précise (modèle + ville), shooting thématique (2 critères), reportage (rareté + ville), couverture (type + note du jury minimale). 2 contrats acceptés au plus ; livrés par une photo gardée et reconnue (ou notée par le jury). XP 150 à 400, 2 trophées. |

### Phases suivantes
| Phase | Fonctions | Statut |
|---|---|---|
| 2 · Gameplay | ~~Jury IA (note /100)~~, ~~règle de duel Jury IA~~, ~~Car Bingo solo~~, ~~Wanted solo~~ (voir ci-dessus), ~~Car Bingo et Wanted multijoueur~~, ~~Rarity Battle~~, Marathon (abandonné à la demande), Expert automobile, combos, viseur (grille, niveau) | À faire |
| 3 · Fidélisation | ~~Missions quotidiennes et hebdo~~ (voir ci-dessus), ~~défi du jour (local)~~, ~~collections thématiques~~, ~~contrats~~, garage permanent, carte personnelle, Photo Mystère, Hot or Cold, exploration réaliste | À faire |
| 4 · Communauté | Comptes, cloud, amis, classements, duels asynchrones, rang, radar communautaire | Backend (Supabase ou Firebase à comparer) |
| 5 · Compétition | Battle Royale, tournois, spectateur, événements, saisons | Backend (PeerJS insuffisant pour 4 à 8 joueurs fiables) |
| 6 · Exploration | Mode historique | Bloquée : l'API officielle n'expose pas les anciennes images ; pas de contournement. |

## 4. Comment tester

- Unitaires : `node tests/progress.test.js` et `node tests/modes.test.js`.
- Bout en bout : serveur local (`python3 -m http.server`) + scripts Playwright (non versionnés, voir l'historique des PR).
- Mode démo : `index.html?demo` (aucune progression enregistrée).

## 5. Journal
- 2026-12-10 · V2.0 étape 1 : CarDex, raretés, XP, niveaux, profil, export/import, animations. Cache `?v=45`.
- 2026-12-10 · V2.0 étape 2 : trophées (25), statistiques de clichés et de duels. Cache `?v=46`.
- 2026-12-10 · V2.1 étape 1 : Jury IA en solo, contre la montre et Open World. Cache `?v=47`.
- 2026-12-10 · V2.1 étape 2 : règle de duel Jury IA. Cache `?v=48`.
- 2026-12-11 · Photos Wikipédia dans le CarDex. Cache `?v=51`.
- 2026-12-11 · Nouvelle rareté « Courante » (17 sportives et premium répandues) ; « Commune » = 72 voitures du quotidien (Clio II à V, 206, 207, C3…), départage par années. Cache `?v=52`.
- 2026-12-11 · 83 modèles parmi les plus vendus dans les autres pays du jeu (F-150, Hilux, Land Cruiser, N-Box, Myvi…), 16 marques. Cache `?v=53`.
- 2026-12-11 · Modèles hors catalogue ajoutés au CarDex du joueur avec la rareté, la catégorie et le pays proposés par Gemini (même appel que la reconnaissance, confiance ≥ 0,6 ; Légendaire/Mythique seulement si confiance ≥ 0,8, sinon Épique ; badge « IA »). Stockés dans le profil (`custom`). Cache `?v=54`.
- 2026-12-11 · Car Bingo solo (grilles Classique, Supercars, JDM, Américaines, Couleurs, Marques, Pays). Cache `?v=55`.
- 2026-12-11 · Mode Wanted solo (3 difficultés). Cache `?v=56`.
- 2026-12-11 · Missions quotidiennes et hebdomadaires. Cache `?v=57`.
- 2026-12-11 · Collections thématiques du CarDex (22). Cache `?v=58`.
- 2026-12-11 · Défi du jour (local, une tentative officielle par jour). Cache `?v=59`.
- 2026-12-11 · Rarity Battle, Car Bingo et Wanted en duel, contrats. Cache `?v=60`.
- 2026-12-11 · Fenêtres Car Bingo et Wanted harmonisées (réglages en boutons, aperçu de la grille ou de la cible avec tirage, destination dans les deux, boutons fixés en bas). Cache `?v=61`.
- 2026-12-11 · Homogénéisation : palette en variables CSS, Inter 700/800 chargée, toutes les fenêtres de mode sur le même modèle (Duel, Open World, Contre la montre, Défi du jour, Contrats), textes et règles mis à jour, noms de collections en français, espaces insécables dans les messages, débordements mobiles corrigés (360 à 1400 px). Cache `?v=62`.
- 2026-12-12 · Retours de test : contour blanc du bandeau de valeur, bouton « Passer » (sans retouche), CarDex plus clair (description justifiée, filtres repliables sur mobile, compteur et « Effacer les filtres »), fiche modèle qui défile avec boutons fixés en bas, générations séparées (99 modèles, 390 générations, années connues seulement ; génération photographiée déduite du code ou des années de Gemini ; photo Wikipédia de la génération si elle existe), lieu choisi à la main en tête du menu Voyager, mini-carte agrandissable sur mobile, aperçu ouvert jusqu’à la fin de la reconnaissance, légende Magazine avec la ville et la rue de la photo (espacées). Cache `?v=64`.
- 2026-12-11 · Destination de départ : liste maison avec drapeaux, villes regroupées par pays (ordre alphabétique) ; mêmes groupes par pays dans le salon du duel et les fenêtres de mode. Cache `?v=65`.
- 2026-12-11 · Viseur sur ordinateur : cadre 16:10 en pleine hauteur sur les écrans larges, côtés assombris comme sur mobile ; la photo couvre exactement le cadre (photoFov), la focale affichée suit. Cache `?v=66`.
- 2026-12-11 · Bandeau jaune de l’ccueil (Carspotting · Supercars · Street View) : ombre de contour blanche au lieu de rouge. Cache `?v=67`.
- 2026-12-11 · Bandeau jaune de l’ccueil sans contour, à la demande de l’utilisateur. Cache `?v=68`.
- 2026-12-11 · Menu Voyager (Chercher une ville) : villes du jeu regroupées par pays, drapeau en intertitre, recherche aussi par pays. Cache `?v=69`.
- 2026-12-11 · Identification plus rapide : le modèle léger part avec l’image simple 640 px (sans attendre la photo HD), prompt court, réflexion « minimal » (repli « low » mémorisé), sortie limitée ; le modèle complet garde la photo HD 1024 px ; connexion Gemini ouverte dès qu’on vise. Cache `?v=70`.
- 2026-12-11 · Mini-carte : molette et pincement sans Ctrl (gestureHandling greedy), zoom du monde entier (1) à la rue (21), boutons + / − en haut à gauche ; même place et même taille. Cache `?v=71`.
- 2026-12-11 · Boutons + / − du zoom photo supprimés à la demande de l’utilisateur (zoom à la molette sur PC, au pincement sur mobile) ; reste le drapeau « retour au départ ». Cache `?v=72`.
- 2026-12-11 · Accueil en paysage sur ordinateur (≥ 1080 px de large) : 3 colonnes Vitrine / 01 Ton garage / 02 Choisis ton mode, sans défilement de page, modes en tuiles avec sous-titre ; mobile inchangé. Menu des destinations ouvert vers le haut si la place manque. Règles : zoom à la molette ou au pincement. Cache `?v=73`.
- 2026-12-11 · Accueil paysage : accroche sous le carrousel équilibrée (lignes de longueur homogène, « 3 meilleurs » insécable). Cache `?v=74`.
- 2026-12-11 · Refonte de l'accueil : en-tête compact (logo, CarDex + compteur, plaque du pseudo, Réglages), bloc solo (accroche, destination, grand bouton rouge, Rolls verte dans une rue de nuit en CSS), garage (niveau, barre, « Encore X XP avant le niveau Y », missions, contrats), 6 modes en grille 3 × 2 (Défi du jour en premier). Clés Google/Gemini et son dans une fenêtre Réglages ; clé Google manquante au lancement → Réglages puis reprise du mode choisi. Mobile : solo, modes, garage. Néons, textures et italique allégés. Cache `?v=75`.
- 2026-12-11 · Accueil : le carrousel des 6 voitures (animation, flash et versions tunées) revient dans la rue du bloc solo, à la place de la Rolls seule. Cache `?v=76`.
- 2026-12-11 · CarDex mobile : les boutons de rareté (Commune, Courante…) passent à la ligne au lieu de défiler. Cache `?v=77`.
- 2026-12-11 · CarDex ordinateur : phrase d'intro sur une seule ligne. Cache `?v=78`.
- 2026-12-11 · Accueil : la liste « Destination de départ » s'ouvre par-dessus les autres blocs au lieu d'être coupée par le bloc solo. Cache `?v=79`.
- 2026-12-12 · Accueil : en-tête en 3 zones, logo centré, CarDex à gauche, plaque et Réglages à droite (mobile : CarDex · logo · ⚙ puis plaque). Cache `?v=80`.
- 2026-12-12 · En-tête : même espace entre CarDex et le logo qu'entre le logo et la plaque. Cache `?v=81`.
- 2026-12-12 · En-tête : logo descendu de quelques pixels (centrage visuel). Cache `?v=82`.
- 2026-12-12 · Plaques façon plaque française (bande UE 12 étoiles + F, bande bleue à droite, liseré noir, contour blanc) ; contour blanc au lieu de rouge pendant la saisie du pseudo. Cache `?v=83`.
- 2026-12-12 · Plaques du monde (plates.js) : 23 plaques dessinées en CSS, une par pays des destinations (UE, UK, Suisse, Monaco, Dubaï, Californie, Ontario, Japon…), choix dans les Réglages (localStorage superspot.plate), envoyée à l'adversaire en duel (champ pl du hello). Cache `?v=84`.
- 2026-12-12 · Plaque de Monaco refaite d'après le modèle officiel fourni par l'utilisateur (gris clair, cadre bleu, écusson à losanges + MC, « PRINCIPAUTE DE MONACO »). Cache `?v=85`.
- 2026-12-12 · Plaque de Monaco recopiée sur le modèle officiel fourni (écu blanc à pointe, 2019, MC sous l'écu, cadre argent/bleu). Cache `?v=86`.
- 2026-12-12 · Plaques revues d'après Wikipédia : Suisse (écus en forme de blason, Zurich), Arabie saoudite (bande blanche, KSA horizontal), Koweït (noir, KUWAIT + الكويت), Californie (dmv.ca.gov), Japon (hiragana), NSW (NEW SOUTH WALES), Cap-Occidental (sans texte inventé). Cache `?v=87`.
- 2026-12-12 · Royaume-Uni : plaque arrière jaune sans bande bleue (la plupart n'en ont pas, d'après Plonkit). Cache `?v=88`.
- 2026-12-12 · Langues : sélecteur à drapeaux dans l'en-tête (English, Français, Español, Deutsch (Sie), Русский, 简体中文). Le jeu reste écrit en français ; i18n.js traduit l'affichage avec i18n/<langue>.js (sources dans tools/i18n). Dates, nombres, noms de pays et recherche de lieux suivent la langue, le jury IA répond dans la langue choisie. Corrige aussi l'aperçu de grille des fenêtres Car Bingo et Wanted. Cache `?v=89`.
- 2026-12-12 · Plaque du pseudo : pseudo centré dans la partie blanche quelle que soit sa longueur (une bande droite invisible le décalait), police réduite pour qu'un long pseudo tienne en entier. Cache `?v=90`.
- 2026-12-12 · Accueil : icônes dessinées (SVG) à la place des emojis pour les modes, missions, contrats et CarDex ; garage enrichi (voiture la plus rare, note max du jury, villes, victoires en duel, dernières découvertes) qui occupe toute la hauteur à droite ; vitrine « Tes derniers clichés » (miniatures des 8 dernières photos gardées, localStorage superspot.showcase, pas en démo). Mobile : le bouton CarDex ne passe plus sous le logo. Cache `?v=91`.
- 2026-12-12 · Accueil (vers 18/20) : panneau lumineux dans la scène de rue qui fait défiler tes dernières photos (caché sans photo), statut réel sur les cartes Duel, Open World, Car Bingo et Wanted, dernières découvertes sur deux lignes (6 au plus), en-tête avec liseré néon et barre de progression du CarDex. Cache `?v=92`.
- 2026-12-12 · Accueil : 4 dernières découvertes (la liste ne déborde plus), record de Contre la montre (stats.timedGames / timedBest = temps le plus court pour les 10 clichés, chrono hors pauses ; pas en démo) affiché sur sa carte, liseré néon de l'en-tête et barre du CarDex plus visibles. Cache `?v=93`.
- 2026-12-12 · Responsive : en-tête compact sur tablette (720-999 px, le bouton Réglages sortait de l'écran), bandeaux Missions/Contrats sur deux lignes quand le garage est étroit (requête de conteneur, plus de « Contrat… » coupé), titre de niveau sur plusieurs lignes. Audit 360/390/430/768/1000/1400/1920 px en fr, en, es, de, ru, zh. Cache `?v=94`.
- 2026-12-12 · En-tête mobile rangé (demande de l'utilisateur) : langue (drapeau seul) | logo centré | réglages, puis plaque | CarDex. Corrige aussi le menu des langues coupé par l'en-tête (overflow). Cache `?v=95`.
- Mobile : panneau néon des dernières photos masqué dans la rue (trop chargé), badge « Carspotting · Supercars · Street View » centré. Cache `?v=96`.
- Accueil : décor de rue remplacé par la photo de nuit fournie par l'utilisateur (img/street-bg.webp, 1747 px, et street-bg-sm.webp pour le mobile), immeubles et lampadaires dessinés retirés, carrousel inchangé. Cache `?v=97`.
- Carrousel : Maybach remplacée par la Mercedes Classe S d'origine et sa version custom fournies par l'utilisateur (1600×720, au lieu de 600×270), mêmes fichiers img/car-maybach*.webp. Cache `?v=98`.
- Carrousel : les 5 autres voitures (Aventador SVJ, LaFerrari, Chiron, Jesko, Cullinan) remplacées par les images d'origine et custom fournies par l'utilisateur, 1600×720, cadrage normalisé (voiture d'origine à 81 % de la largeur, roues à 97 % de la hauteur, même transformation pour la custom). Cache `?v=99`.
- Carrousel : un décor par voiture (img/bg-0..5.webp, 1600 px + -sm 900 px pour le mobile ; Classe S quai violet, Aventador terrasse verte, LaFerrari circuit, Chiron pont bleu, Jesko montagnes, Cullinan palace), fondu .9 s synchronisé avec le changement de voiture (initHeroFan), décor fixe pendant le flash custom, ombre de contact sous la voiture (.fan-car::before, derrière les néons). Les 6 décors sont dans le DOM, donc préchargés. Cache `?v=100`.
- Carrousel : 2 easter eggs (Fast & Fourrage = tracteur, décor ferme bg-6 ; Caravane Turismo, décor aire de caravanes bg-7), .fan-car.egg, hors CarDex. initHeroFan réécrit : 18 % de chances à chaque passage (au moins 2 supercars entre deux, jamais le même deux fois de suite, au plus tard après 12 voitures), chargés après la page. Cache `?v=101`.
- Menu Destination : dé « Aléatoire » recentré verticalement (.flag-none n'utilise plus la boîte 20×15 des drapeaux). Cache `?v=102`.
- CarDex : photos ajoutées pour les 19 modèles qui n'en avaient pas et pour 261 générations (fichiers Wikimedia choisis et vérifiés à la main, table IMG de cars.js) ; Citroën Ami 2020 (IA) : photo du modèle électrique et non plus de l'Ami 6. Cache `?v=103`.
- CarDex, fiche d'un modèle : adresse complète du lieu de la première découverte + lien « voir sur Google Maps » (adresse enregistrée à la découverte ; pour les anciennes, retrouvée via Geocoding si la clé l'autorise, sinon via Street View). Cache `?v=104`.
- CarDex mobile : « Modèles » centré verticalement dans son onglet ; noms des modèles plus rognés à droite (marge pour l'italique, coupée par l'opacité sur iOS). Cache `?v=105`.
- CarDex, « Première découverte » : seulement la date et l'adresse exacte du cliché (plus le point de départ de la partie) ; l'historique affiche aussi l'adresse du cliché. Cache `?v=106`.
- CarDex : première fiche technique vérifiée (Audi Q7 4M : génération, plateforme, moteurs, 0-100, boîte, dimensions, poids, prix neuf France) avec sources citées ; table SPECS + specOf dans cars.js (par id ou marque+modèle, puis année/génération). Prix neuf : Europe, sinon USA/Japon. Cache `?v=107`.
- CarDex : fiches techniques de 222 modèles et 352 générations extraites des encadrés Wikipédia (en) (data/specs.json, chargé à la première fiche ouverte ; production, plateforme, moteurs, puissance et 0-100 si l'article a un tableau des moteurs, batterie, autonomie, boîte, dimensions, poids), source citée. Prix neuf : pas encore (recherche par modèle). Cache `?v=108`.
- Fiches techniques : termes anglais traduits ; 632 fiches sur 638 (versions de génération retrouvées via leurs articles dédiés, les 6 restantes sans données dans les sources) ; prix neuf (source Wikipédia) sur 44 fiches, le reste à chercher modèle par modèle. Cache `?v=109`.
- 2026-12-12 : prix neufs, lot 1 (marques européennes, coréennes et japonaises vendues en France) : 47 prix de L'argus (tarif le plus bas, version citée), lien « Prix neuf : L'argus » dans les sources de la fiche ; 91 fiches sur 632 ont un prix. Cache `?v=110`.
- 2026-12-12 : prix neufs, lot 2 : 29 sportives et modèles de luxe actuels (Porsche, Mercedes, BMW M, Audi RS, Urus, Bentayga, DBX, DB12, Emira, MC20, Giulia QV) ; 120 fiches sur 632 ont un prix. Cache `?v=111`.
- 2026-12-12 : prix neufs, lot 3 : 32 modèles (américains et asiatiques au prix des États-Unis via cars.com quand ils ne sont pas ou plus vendus en France, sinon L'argus) ; 152 fiches sur 632 ont un prix. Cache `?v=112`.
- 2026-12-12 : Open World : grande carte sous la recherche (même style que la mini-carte du jeu, couverture Street View en bleu, zoom molette/pincement/boutons), clic = lieu choisi (adresse par géocodage inverse si possible, sinon coordonnées), bouton « Jouer ici ». Cache `?v=113`.
- 2026-12-12 : prix neufs, lot 4 : 23 modèles (supercars et luxe : Purosangue, Revuelto, GT3 RS, 750S, Artura, Gemera, Utopia, Vantage, Continental GT, Rolls ; SL, Série 1, Model Y, Atto 3, Civic Type R ; Corolla Cross et Prius au prix américain ; Jimny, Ativa, X50 au prix local) ; 175 fiches sur 632 ont un prix. Cache `?v=114`.
- 2026-12-12 : Open World : carte réduite (32 vh, 300 px max) et consigne « En jeu, clique… » remontée sous la recherche, pour que tout tienne sans défiler. Cache `?v=115`.
- 2026-12-12 : menu Voyager sur mobile : liseré gauche du lieu actuel en blanc au lieu du cyan. Cache `?v=116`.
- 2026-12-12 : synchro PC / mobile sans compte : Réglages › « Synchroniser PC et mobile » (code de transfert compressé SSP1, copier puis coller + Fusionner) ; P.mergeProfiles (union des découvertes, observations, trophées, villes, favoris ; XP et stats au maximum ; refaire la même fusion ne change rien ; copie de secours superspot.profile.backup). L'import de fichier du CarDex fusionne aussi au lieu de remplacer. Cache `?v=117`.
- 2026-12-12 : compte Google (sync.js) : Firebase Auth (projet superspot-a47e3, SDK gstatic 13.5.0 chargé à la demande) + document Firestore users/{uid} via l'API REST (champ data = code SSP1). Connexion dans Réglages › Compte Google ; à la connexion, à l'ouverture et 4 s après chaque progrès : lecture, fusion (voitures réunies ; XP et compteurs = compte + progrès locaux depuis la dernière synchro, base dans superspot.cloudBase), écriture. Règles Firestore : chaque joueur ne lit/écrit que users/{son uid}. Cache `?v=118`.
- Prix neufs lot 5 : 55 fiches de plus (GR86, City, Triton, Navara, Hiace + anciennes générations Renault, Peugeot, Citroën, Dacia, Opel avec la fourchette « Prix du neuf » de L'argus sur toute la carrière), 230/632 fiches avec prix. Cache `?v=119`.
- Prix neufs lot 6 : 24 fiches (Fiat Punto/Panda, Ford Fiesta/Focus/Kuga, Toyota Yaris III/RAV4/Prius, Renault Zoe ; fourchettes L'argus par génération), 254/632. Cache `?v=120`.
- Prix neufs lot 7 : 43 fiches BMW, Audi, Mercedes (Série 1/3, X5, M3, M5, A3, A4, RS6, R8, Classe A/C/E/S, SL ; fourchettes L'argus par génération), 297/632. Cache `?v=121`.
- Prix neufs lot 8 : 26 fiches VW Golf/Polo/Tiguan, Seat Ibiza/León, Skoda Octavia/Fabia, Qashqai J10, Micra K14, Sportage IV (L'argus par génération), 323/632. Cache `?v=122`.
- Mode administrateur (admin.js) : connecté avec un compte admin, bouton « Modifier les textes » en bas à gauche ; clic sur un texte → éditeur (Enregistrer / Texte d'origine) ; textes rangés dans Firestore site/texts (lisibles par tous, écriture réservée aux admins par les règles Firestore, liste des admins uniquement dans les règles, pas dans le code). Appliqués par i18n.js par-dessus l'original et la traduction, par langue. Cache `?v=123`.
- Mode admin, images (admin-media.js) : clic (ou Alt + clic) sur une image, un fond ou un picto → médiathèque : importer une image (compressée en WebP < 700 Ko, rangée dans Firestore media/{id}, pas de Firebase Storage payant) ou choisir une image/picto du site ; remplacement pour tous les joueurs via site/images (balises img, fonds CSS, styles en ligne, pictos <use>). Médiathèque consultable avec téléchargement. Bouton « Modifier le site ». Cache `?v=124`.
- Carrousel : Pagani Huayra ajoutée (images d'origine, custom orange et décor lac au coucher du soleil fournis par l'utilisateur, générés avec ChatGPT) : détourage rembg, halo néon récupéré sur le fond blanc, même cadrage que les autres (81 % de largeur, roues à 97 %), décor bg-8 (1600 px + -sm 900 px). Ordre des décors .sbg = ordre des .fan-car. Cache `?v=125`.
- Carrousel : Huayra custom passée en rose néon et décor parking souterrain violet (trop proches de la Koenigsegg orange au lac), nouvelles images de l'utilisateur. Cache `?v=126`.
- 2026-12-12/13 (nuit) : prix neufs lot 9 (Qashqai J11, Micra K11-K13, Mini R50/R56/F56, Sportage I-III, Tucson I/ix35/III, Picanto, i20, i30, Jazz, Smart fortwo, CX-5, Mazda 3, MX-5 NC, Passat B5/B7/B8, Note, Juke, Porsche Cayman/Boxster/Cayenne/Panamera ; L'argus), 369/632 fiches avec prix. Cache `?v=127`.
- Nuit du 12-13/12 : prix neufs lot 10 (208 I, Partner II, C5 Aircross, T-Roc, C-HR, Q5 I, Evoque I, Range Rover P38/L322/L405, Fiat 500 ; L'argus), 380/632. Cache `?v=128`.
- Nuit du 12-13/12 : prix neufs lot 11 (Ferrari 458 Italia/Spider, 488, Portofino ; L'argus), 384/632. Cache `?v=129`.
- 2026-12-12 : carrousel d'accueil + Porsche 911 Turbo S Cabriolet (gris craie → bleu néon, images ChatGPT de l'utilisateur déjà détourées) avec décor plage de Miami (bg-9). Cache `?v=130`.
- 2026-12-12 : carrousel + Renault Clio III (bleue → verte tunée, images ChatGPT de l'utilisateur, cadrée plus petite car plus haute) avec décor station-service dans le désert (bg-10). Cache `?v=131`.
- 2026-12-12 : carrousel + Citroën C3 I (grise → jaune tunée, images ChatGPT de l'utilisateur) avec décor volcanique (bg-11). Cache `?v=132`.
- 2026-12-12 : carrousel + Lexus LFA (blanche → lilas tunée, images ChatGPT de l'utilisateur) avec décor temple japonais aux cerisiers (bg-12). Cache `?v=133`.
- 2026-12-13 : carrousel + Mercedes Sprinter (blanc → chrome tuné, images ChatGPT de l'utilisateur) avec décor hangar à jet privé (bg-13). Cache `?v=134`.
- 2026-12-13 : 3e easter egg du carrousel « Bass Palette » : chariot élévateur (rouge → bordeaux tuné avec caissons de basses, images ChatGPT de l'utilisateur), décor port de nuit (bg-14), surgit comme le tracteur et la caravane. Cache `?v=135`.
- 2026-12-13 : 4e easter egg du carrousel « Bus Galactique » : bus scolaire (jaune → holographique violet, images ChatGPT de l'utilisateur), décor désert de la zone 51 avec soucoupe (bg-15). Cache `?v=136`.
- 2026-12-13 : 5e easter egg du carrousel « Golf GTI » : voiturette de golf (blanche → vert anglais et or, images ChatGPT de l'utilisateur), décor golf de Dubaï (bg-16). Cache `?v=137`.
- Nuit du 12-13/12 : prix neufs lot 12 (Ferrari F12/812/California, Lamborghini, McLaren, Aston DB9/DB11, Bentley, Rolls, AMG GT, Porsche 911 993-991, M2, M4, RS6 ; L'argus), 415/632. Cache `?v=138`.
- Nuit du 12-13/12 : prix neufs lot 13 (M8, i8, SLS, 718 Cayman/Boxster, Carrera GT, GT-R, 350Z, LC, GT86 ; L'argus), 425/632. Cache `?v=139`.
- Carrousel : 6e easter egg « Tuk-Tuk Royal » (tuk-tuk bleu/rouge → cuivre, dragon doré, néon turquoise) devant un marché de nuit de Bangkok (bg-17). Cache `?v=140`.
- Prix neufs, lot 14 (L'argus) : NSX I/II, S2000, GranTurismo, F-Type, 4C, RC F, Model S. Cache `?v=141`.
- Carrousel : BMW M4 (jaune → rose widebody, jantes BBS, néon rose) devant la porte de Brandebourg (bg-18). Cache `?v=142`.
- Prix neufs, lot 15 (L'argus) : M3 E46, SLR, Corvette C6/C7, Camaro 5e/6e gén., RS4 B9, Outlander, CR-V, Santa Fe, Sorento, Jimny, Niva, Granta, Ranger. Cache `?v=143`.
- Prix neufs, lot 16 (hors Europe : cars.com, nissan.co.jp) : Escape, Camry, G80, Ram 1500, Wrangler TJ, Note E13. Cache `?v=144`.
- Prix neufs, lot 17 (italpassion.fr) : SF90, 296, F8, 488 Pista, Veneno. Cache `?v=145`.
- Prix neufs, lot 18 (italpassion.fr) : LaFerrari Aperta, Huayra, Zonda, MC12, 458 Speciale/A, F50. Cache `?v=146`.
- Prix neufs, lot 19 (carwhere.com, prix annoncés) : Regera, Jesko, CCX, Veyron, Divo, La Voiture Noire, Nevera. Cache `?v=147`.
- Prix neufs, lot 20 (cars.com) : Challenger III, Viper VX, Acura NSX. Cache `?v=148`.
- Prix neufs, lot 21 : Mustang S550 (L'argus), Mustang S197/SN95/Fox, Corvette C4/C5, Camaro 4e gén., Viper SR I/SR II/ZB I/ZB II (cars.com). Cache `?v=149`.
- Prix neufs, lot 22 : 86 prix proposés par ChatGPT (fichier de l'utilisateur), chaque source vérifiée une à une ; 24 refusés (source illisible ou ne confirmant pas le prix). Cache `?v=150`.
- Logo de l'en-tête agrandi (lettres de 44 à 56 px sur ordinateur, même rapport ×1,27 sur tablette et mobile), à la demande de l'utilisateur. Cache `?v=151`.
- Mode admin : boutons Alignement (Par défaut / Centrer / Justifier) dans l'éditeur de texte ; enregistré dans site/texts (_align par langue). Cache `?v=152`.
- Mode admin : l'éditeur affiche et modifie le paragraphe entier, mots en couleur compris (entre [crochets]). Cache `?v=153`.
- Prix neufs : 15 prix de la liste ChatGPT (modèles asiatiques et autres) vérifiés sur leur source ; 588 / 632 fiches avec prix. Cache `?v=154`.
- Prix neufs : 28 prix de la 2e liste ChatGPT vérifiés sur leur source ; 616 / 632 fiches avec prix. Cache `?v=155`.
- Prix neufs : 11 prix de la 3e liste ChatGPT vérifiés (Evo I–V, R32, STI, Elise S2, Camaro 1, Alphard, Tanto) ; 627 / 632. Cache `?v=156`.
- Prix neufs : 5 derniers prix (T4, Fiesta Mk4, Astra F, Ibiza I, Porter), extraits confirmés par l'utilisateur ; 632 / 632 fiches avec prix. Cache `?v=157`.
- Fiche technique : prix neuf converti en € et en $ sous le prix d'origine (price-conv.js ; taux BCE du 10/12/2026, dong via la Banque d'État du Vietnam, anciennes monnaies au taux fixe de l'euro, sans inflation ; Reichsmark non converti). 631 / 632. Cache `?v=158`.
- Mode admin : chaque champ des fiches techniques est corrigeable (clic sur la valeur en mode édition) ; corrections dans site/texts, clé _specs (fiche → champ → texte), toutes langues ; « Texte d'origine » rétablit la valeur. Cache `?v=159`.
- Mode admin, fiches : l'éditeur montre la ligne entière, « dernière génération : » compris (retiré à l'enregistrement, ajouté à l'affichage). Cache `?v=160`.
- CarDex : fiche technique automatique des modèles ajoutés par l'IA (wikispec.js) : infobox de l'article Wikipédia (en) de sa photo, même extraction que data/specs.json (sans tableau moteurs ni prix), cache localStorage superspot.aispec ; corrigeable dans le mode admin. Cache `?v=161`.
- Listes déroulantes toujours ouvertes vers le bas (demande de l'utilisateur) : dropdown.js remplace l'affichage de tous les <select> (CarDex, Bingo, Wanted, salon du duel…) par une liste maison ; le <select> reste la source de vérité. La destination de l'accueil ne s'ouvre plus vers le haut. Cache `?v=162`.
- Duel : chaque manche dans un lieu différent (demande de l'utilisateur, « 3 fois la même carte ») : destination aléatoire = nouvelle ville à chaque manche (live.used) ; ville choisie = autre point de départ de la ville, à ±400 m (live.usedPts) ; Open World inchangé. Textes d'aide mis à jour (6 langues). Cache `?v=163`.
- Reconnaissance : sur 429 (quota par minute de Gemini gratuit, photos prises d'affilée) on attend le délai indiqué par Google puis on réessaie (avant : repli direct sur Cloud Vision, d'où « Jeep », « Hyundai », « BMW M Coupe Roadster » sans cote en duel le 13/12). Photos gardées reconnues par Vision : nouvel essai Gemini avant l'envoi du duel (45 s max) et à la fin d'une partie solo. Verdict : « ≈ » devant un nom venant de Vision. Cache `?v=164`.
- Numéro de version en bas à droite de l'accueil (#app-version, tiré du ?v=N de game.js chargé) : pour vérifier qu'on a la nouvelle version après Ctrl+F5. Cache `?v=165`.
- Accueil : panneau néon « dernier cliché » retiré du carrousel des voitures (demande de l'utilisateur) ; les photos restent dans « Tes derniers clichés ». Cache `?v=166`.
- Numéro de version décalé à 30 px du bord droit (caché par la barre de défilement de l'accueil sous Windows). Cache `?v=167`.
- 13/12 : la mise en ligne GitHub Pages de la v166 a échoué côté GitHub (« Deployment failed ») et la relance est restée bloquée en file ; nouvelle PR pour déclencher une publication neuve.
- Jeu : bouton « Année » (horloge) à côté du nom de la ville : liste des autres passages de la Google Car au même endroit (champ « time » NON DOCUMENTÉ de getPanorama, accepté par l'utilisateur le 14/12) ; choisir une date ouvre l'image de cette année avec le même point de vue. Si Google retire le champ : « Pas d'autre année ». Cache `?v=179`.
- v198 — Nouveau jeu **SuperSpot Monuments** (`monuments.html`, dossier `monuments/`) : solo ou duel en direct, un monument tiré au sort (31), son histoire et des indices qui arrivent en même temps chez les deux joueurs ; il faut le photographier le plus vite possible (validation par distance et cadrage, sans IA). Écran « Choisis ton jeu » à l'ouverture du site (game-pick.js, une fois par onglet, pas sur un lien d'invitation ni une partie à reprendre) et bouton « Jeux » sur l'accueil de SuperSpot. game.js de SuperSpot inchangé. Cache `?v=198`.
- v199 — SuperSpot Monuments déplacé dans son propre dépôt (latix63/superspot-monuments, GitHub Pages séparé) à la demande de l'utilisateur : monuments.html, monuments/ et tests/monuments.test.js retirés d'ici ; la carte Monuments de « Choisis ton jeu » mène à https://latix63.github.io/superspot-monuments/. Cache `?v=199`.
- Photos 360° de particuliers (ex. Monaco 2017, « © Juanjo Montoliu Blanch ») : la photo sortait décalée par rapport au viseur. On garde ces images (demande de l'utilisateur) et on corrige l'inclinaison envoyée à l'API Static avec data.tiles.originPitch (champ NON documenté, lu une fois par panorama) ; images Google inchangées. Sens de la correction à confirmer sur le vrai Street View (console : « Photo 360° de particulier »). Cache game.js `?v=180`.
- Étiquette du modèle (planche-contact, aperçu) : nom complet avec la génération (« Renault Clio V (2019–) »), sur sa propre ligne dans la planche-contact (avant : « Volksw… ») ; clic = recherche Google « marque modèle génération année ». game.js et style.css `?v=211`.
- Photo HD (1280 px) à tous les zooms : au téléobjectif le jeu prenait l'image simple de 640 px, pixellisée sur Ton garage. game.js ?v=212.
- Planche-contact : photo entière visible, étiquette modèle + cote sous la photo (plus par-dessus), adresse en dessous ; « ? » de doute retiré du nom. game.js et style.css ?v=213.
- Planche-contact : étiquette du modèle harmonisée (nom en gras, cote en pastille dorée, Google Lens en bouton contour à droite, séparateur avant l'adresse). style.css ?v=214.
- v215 : planche-contact, modèle et années sur une seule ligne (texte réduit, « … » si trop long).
- v216 : garage, une seule photo gardée = carte limitée à 760 px de large et centrée (image toujours en HD).
- v217 : la version affichée = plus grand ?v des fichiers chargés (un changement CSS seul la fait aussi monter).
- v218 : planche-contact, années de production sur une 2e ligne sous le modèle.
- v219 : Car Bingo, durée « ∞ Illimité » (sans chrono), grille rangée à gauche (ne chevauche plus « Choisir mes photos » ni l'aperçu), 1-2 cases faciles selon le pays de la destination (ex. New York : un taxi, voiture américaine…), Gemini signale les taxis.
- v220 : Car Bingo, drapeaux en images dans la grille (Windows n'affiche pas les émojis drapeaux), grille déplaçable (glisser l'en-tête, position mémorisée) et réductible (bouton –).
- v221 : Car Bingo solo, « Passer » actif même sans photo choisie (mode découverte, pas de jugement).
- v222 : résultats Car Bingo en petit en haut à droite, et cases cochées affichées sur chaque photo.
- v223 : Car Bingo, case « Peu commune ou mieux » remplacée par « Nouveau modèle au CarDex ».
- v224 : Car Bingo classique plus varié et plus faisable : voiture française, Renault, Peugeot, Toyota, citadine, monospace, utilitaire, « Moins de 10/20 k€ » ; 1 seule case difficile (luxe, supercar, >200 k€…) en 3×3, 2 en 4×4.
- v225 : Car Bingo, joker (1 en 3×3, 2 en 4×4) en solo pour changer une case non cochée ; grille Marques limitée aussi.
- v226 : fenêtre Car Bingo en 2 colonnes sur ordinateur (réglages à gauche, durée + grille + destination à droite).
- v227 : fenêtre Car Bingo, Destination passée en bas de la colonne de gauche, alignée sur le bas de « Ta grille ».
- v228 : fenêtre Car Bingo, plus de changement d'affichage de « Ta grille » au survol.
- v229 : fenêtre Car Bingo en 4×4, Destination remonte sous « Pour gagner » (3×3 inchangé).
- v230 : Car Bingo, cases cochées dès le premier résultat rapide de Gemini (aperçu), puis recalculées avec le résultat définitif.
- v231 : Car Bingo, cases locales plus nombreuses (2 en 3×3, 3 en 4×4) avec les marques les plus vues par pays (USA : Ford, Chevrolet, Jeep, Tesla, Toyota, Honda… ; Japon : Toyota, Honda, Nissan, Mazda…) ; Honda, Nissan, Hyundai, Kia, Chevrolet, Jeep ajoutés à la grille Classique ; bouton de la grille toujours visible en partie sans chrono.
- 19/12/2026 (v232) : Bingo/Wanted/Défi : bouton fermer retiré, pictos distincts Réduire (−) / Agrandir (⤢).
- 19/12/2026 (v233) : villes américaines suivies du code de l'État (Scottsdale, AZ) dans le menu, le HUD et le salon.
- 19/12/2026 (v234) : Wanted validé dès l'aperçu Gemini ; cible Mini Cooper accepte Clubman/Cabrio hors catalogue.
- 19/12/2026 (v235) : Contre la montre : 2:00 / 3:00 / 4:00 / 5:00.
- 19/12/2026 (v236) : villes enregistrées : point de départ tiré à ±300 m (au lieu de ±60 m).
- 19/12/2026 (v237) : sous-titre du HUD = rue réelle du point de départ (description Street View).
- 19/12/2026 (v238) : départ à ±500 m ; Monaco + Hermitage, Fairmont, tunnel.
- 19/12/2026 (v239) : listes de destinations : ville seule (quartiers masqués).
- 19/12/2026 (v240) : menu Destination de départ (liste personnalisée) : ville seule.
- 19/12/2026 (v241) : Tokyo fusionné (Roppongi intégré aux points de Tokyo).
- 19/12/2026 (v242) : +19 villes (Australie, Johannesbourg, Pays-Bas, Vancouver, Espagne) + points Séoul ; coordonnées approximatives.
- 19/12/2026 (v243) : Duel en direct : cartes de mode (Classique, Open World, Car Bingo, Wanted) avant de créer la salle.
- 19/12/2026 (v244) : Réglages : obturateur en haut, clés repliées si enregistrées, code SSP1 masqué si compte Google connecté.
- 19/12/2026 (v245) : bouton langue = drapeau seul.
- 19/12/2026 (v246) : plaques FR/IT bande droite, DE pastilles, SA deux lignes (arabe/latin), UK drapeau + UK, Suisse sans canton.
- 19/12/2026 (v247) : plaque FR sans numéro de département.
- 19/12/2026 (v248) : plaque FR sans logo de région (bande bleue vide).
- 19/12/2026 (v249) : Tes derniers clichés : modèle (attend l'identification) + rue de la photo.
- 19/12/2026 (v250) : vitrine de l'accueil sans « ? » d'incertitude.
- 28/12/2026 (v271) : cote estimée affichée dès le résultat rapide de Gemini (aperçu).
- 28/12/2026 (v272) : aperçu Flash-Lite affiché dès 50 % de confiance (au lieu de 70 %).
- 28/12/2026 (v273) : reconnaissance avec Gemini 3.5 Flash-Lite seul (plus de 3.1 ni de modèle complet).
- 29/12/2026 (v274) : Gemini reconnaît aussi les motos et scooters (toutes marques).
- 29/12/2026 (v275) : 2e essai Flash-Lite automatique (image HD) quand le 1er ne trouve pas le modèle.
- 29/12/2026 (v276) : 2e essai confié à Gemini 3.1 Flash-Lite (secours).
- 29/12/2026 (v277) : CarDex + 89 motos et scooters (26 marques, catégorie « Moto & scooter », rareté selon la fréquence dans la rue).
- 29/12/2026 (v278) : années de production de 55 motos (infobox Wikipédia).
- 29/12/2026 (v279) : motos nommées avec la cylindrée (XMAX 300), code interne relégué en génération.
