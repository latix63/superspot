# Traductions

Le jeu est écrit en français ; `i18n.js` traduit l'affichage à la volée avec les dictionnaires `i18n/<langue>.js`.

- `keys.txt` : phrases françaises (`id<TAB>phrase`, `{0}`, `{1}`… pour les parties variables).
- `<langue>.tsv` : traductions (`id<TAB>traduction`). Une ligne plus bas remplace une ligne plus haut ; un id absent reste en français.
- `node tools/i18n/build.js en es de ru zh` regénère `i18n/*.js` et vérifie les `{n}`.

Pour une nouvelle phrase : l'ajouter à la fin de `keys.txt` avec un nouvel id, la traduire dans chaque `.tsv`, relancer `build.js`, puis augmenter `?v=` dans index.html.
