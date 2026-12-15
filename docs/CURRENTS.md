# État du projet

**Échéance : oral le jeudi 17 décembre 2026, de 15 h à 17 h.** Les fonctionnalités sont gelées mercredi 16 au soir.

Références :

- [Sujet](https://app.notion.com/p/gl-conseil/Extension-Chrome-Firefox-et-BDD-v2-4356f6c0f74181218800fc87d65daf7d)
- [Consignes de développement](../AGENTS.md)
- [Présentation et installation](../README.md)
- [Spécifications](SPECIFICATIONS.md)
- [Architecture et modèle de données](ARCHITECTURE.md)
- [Dictionnaire](DICTIONNAIRE.md)
- [Recette](RECETTE.md)

## Reprise

- Toutes les fonctionnalités prévues sont développées : traduction directe et indirecte, exemples, comptes et classeur.
- Les tests automatisés et les contrôles du sujet sont conformes. Le détail est dans la [recette](RECETTE.md#résultats).
- Node.js n'est pas installé sur le poste : toutes les commandes passent par Docker.
- Aucun dépôt distant n'est configuré : les commits restent locaux.
- Tatoeba répond en 3 à 6 secondes. Pour l'oral, consulter avant la démonstration les mots prévus : leurs exemples restent en mémoire tant que l'API tourne.

## TODO

- [ ] Créer le dépôt distant et pousser les commits (propriétaire du projet).
- [ ] Préparer la démonstration orale et relire le code : chacun doit pouvoir expliquer tous les choix.

## VALIDATIONS

- [ ] Mise en page de la fenêtre de traduction et du classeur dans Firefox et Edge (propriétaire du projet).
- [ ] Démarrage du projet par un autre groupe, sur sa machine, en suivant le README.

## BUGS

Aucun bug connu. Les limites assumées sont listées dans les [spécifications](SPECIFICATIONS.md#limites-connues).
