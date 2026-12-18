# CLAUDE.md — Règles permanentes de développement

## 1. Optimisation des tokens

- Analyser uniquement les fichiers nécessaires à la demande.
- Ne jamais relire l'intégralité du dépôt sans nécessité technique.
- Utiliser des recherches ciblées dans le code.
- Lire uniquement les sections pertinentes des fichiers volumineux.
- Privilégier les modifications localisées plutôt que la réécriture complète des fichiers.
- Ne pas analyser les images, ressources et bibliothèques non concernées.
- Éviter les sous-agents lorsque la tâche est simple.
- Éviter les analyses répétitives et redondantes.
- Limiter les explications aux informations essentielles.
- Adapter la profondeur de réflexion à la complexité de la tâche.

## 2. Développement

- Conserver les fonctionnalités existantes.
- Respecter le design actuel du site.
- Ne modifier que ce qui est demandé.
- Réutiliser les fonctions et composants existants.
- Éviter les nouvelles dépendances inutiles.
- Ne pas créer de fichiers temporaires inutiles.
- Vérifier les risques de régression liés aux modifications.
- Préserver la compatibilité ordinateur et mobile.

## 3. Gestion GitHub

- Travailler à partir de la dernière version de la branche principale.
- Vérifier que les modifications précédentes ont bien été fusionnées.
- Mettre à jour le numéro de version du site lorsque nécessaire.
- Créer une branche dédiée à la modification.
- Créer et pousser automatiquement la pull request.
- Fournir directement le lien cliquable de la pull request.
- Ne pas fusionner la pull request sans autorisation explicite.
- Lorsque l'utilisateur indique « C'est fusionné », considérer la modification comme validée.

## 4. Communication

- Répondre en français.
- Être concis et précis.
- Ne pas reproduire de longs extraits de code dans la conversation.
- Ne pas détailler les étapes techniques sauf demande explicite.
- Éviter les demandes de confirmation inutiles.
- Signaler les éventuels problèmes rencontrés.

## 5. Priorité générale

Réduire au maximum la consommation de tokens sans compromettre la qualité du code, la fiabilité des fonctionnalités et la stabilité du site.
