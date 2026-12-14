# État du projet

Le projet est actuellement en phase de préparation : les fonctionnalités principales sont définies, mais l'architecture technique, les sources de traduction et le développement restent à mettre en place.

Reférences:

- ../AGENTS.md : consignes de développement.
- ../README.md : présentation et installation du projet

## Reprise

- Projet en phase d'initialisation.
- Périmètre fonctionnel actuel : traduction français-japonais et classeur personnel.
- Les fonctionnalités de révision, quiz, flashcards et répétition espacée sont exclues du périmètre actuel.
- Technologies envisagées : React, TypeScript, Vite, Node.js, Express et PostgreSQL. Ces choix restent à confirmer.
- Le projet devra être exécutable avec Docker Compose.
- Les sources lexicales japonaises et leur intégration restent à étudier.
- Les décisions techniques définitives devront être documentées dans docs/.

## TODO

- [ ] Confirmer les navigateurs ciblés (Chrome, Firefox ou les deux).
- [ ] Déterminer si les classeurs nécessitent des comptes utilisateurs et une sauvegarde serveur.
- [ ] Choisir et valider la source de traduction japonaise.
- [ ] Définir les technologies et l'architecture définitives.
- [ ] Rédiger les spécifications fonctionnelles et techniques.
- [ ] Concevoir le modèle relationnel PostgreSQL.
- [ ] Définir les endpoints de l'API.
- [ ] Initialiser l'extension navigateur.
- [ ] Initialiser l'API backend.
- [ ] Préparer Docker Compose et les scripts d'initialisation PostgreSQL.
- [ ] Définir les tests à partir des spécifications avant l'implémentation.

## VALIDATIONS

- [ ] Valider le périmètre fonctionnel du traducteur et du classeur.
- [ ] Vérifier que la source lexicale permet de récupérer les écritures, lectures, significations et exemples nécessaires.
- [ ] Valider l'architecture extension / API / base de données.
- [ ] Vérifier que les exigences du sujet concernant PostgreSQL, les permissions, les transactions et les tests sont prises en compte.
- [ ] Vérifier le démarrage du projet sur un environnement vierge à l'aide du README et de Docker Compose.

## BUGS

Aucun bug identifié à ce stade : le développement n'a pas encore commencé.

