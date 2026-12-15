# État du projet

**Échéance : oral le jeudi 17 décembre 2026, de 15 h à 17 h.** Les fonctionnalités sont gelées mercredi 16 au soir.

Références :

- [Sujet](https://app.notion.com/p/gl-conseil/Extension-Chrome-Firefox-et-BDD-v2-4356f6c0f74181218800fc87d65daf7d)
- [Consignes de développement](../AGENTS.md)
- [Présentation et installation](../README.md)
- [Spécifications](SPECIFICATIONS.md)
- [Architecture et modèle de données](ARCHITECTURE.md)

## Reprise

- Les spécifications et l'architecture sont rédigées. Le développement commence.
- Décisions prises : extension sans framework pour Firefox et Edge/Chrome, API Express, comptes utilisateurs, JMdict comme dictionnaire, Tatoeba pour les exemples, LibreTranslate pour les traductions indirectes.
- Node.js n'est pas installé sur le poste : toutes les commandes passent par Docker.
- Aucun dépôt distant n'est configuré : les commits restent locaux.

## TODO

- [ ] Mettre en place Docker Compose, le schéma, les droits et `/health`, puis vérifier que l'extension joint l'API dans Firefox et Edge.
- [ ] Préparer et importer le dictionnaire, puis développer la recherche directe et les exemples.
- [ ] Développer les comptes et le classeur, dont l'enregistrement transactionnel.
- [ ] Développer la traduction indirecte et ses replis.
- [ ] Rédiger le README et consigner la recette du sujet.
- [ ] Préparer la démonstration orale.

Les tests de chaque étape sont écrits à partir des spécifications avant le code.

En cas de retard, réduire dans cet ordre : traduction indirecte français → japonais, toute la traduction indirecte, filtre par étiquette.

## VALIDATIONS

- [ ] Mise en page dans Firefox et Edge (propriétaire du projet).
- [ ] Démarrage depuis un clone vierge en suivant uniquement le README.
- [ ] Contrôles du sujet : persistance, droits PostgreSQL, sécurité de l'API, contraintes, transaction.
- [ ] Taille de l'image LibreTranslate et qualité des traductions de mots isolés.

## BUGS

Aucun bug identifié.
