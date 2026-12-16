# État du projet

**Échéance : oral le jeudi 17 décembre 2026, de 15 h à 17 h.** Les fonctionnalités sont gelées mercredi 16 au soir.

Références :

- [Sujet](https://app.notion.com/p/gl-conseil/Extension-Chrome-Firefox-et-BDD-v2-4356f6c0f74181218800fc87d65daf7d)
- [Consignes de développement](../AGENTS.md)
- [Présentation et installation](../README.md)
- [Spécifications](SPECIFICATIONS.md)
- [Architecture et modèle de données](ARCHITECTURE.md)
- [Dictionnaire](DICTIONNAIRE.md)
- [Performances](PERFORMANCES.md)
- [Recette](RECETTE.md)

## Reprise

- Toutes les fonctionnalités prévues sont développées : traduction directe et indirecte, exemples, comptes, classeur et révision.
- Le 15 décembre, ajout du rōmaji (lectures et recherche), de l'affichage par 5 résultats et du style « papier et vermillon », avec 2 exemples par mot au lieu de 5. Un mot enregistré auparavant garde ses exemples en base, mais seuls les 2 premiers sont affichés.
- Le 15 décembre, version 1.2.0 : auteurs des exemples, page « Sources et confidentialité », suppression de compte, blocage des essais de mot de passe, `Alt+K`, clic droit et export CSV. La version 1.2.1 retire l'écoute des mots, qui demandait une voix japonaise installée sur le poste.
- Le 15 décembre, version 1.3.0 : le classeur n'est plus une page séparée, mais un onglet de la fenêtre, avec un style revu (fiches compactes, barre de recherche, encadré du compte). Depuis la version 1.3.1, « Compte » remplace l'onglet affiché au lieu de s'ajouter au-dessus.
- **Réserve légale :** le dépôt public contient les traductions françaises de JMdict, sans l'accord de leurs auteurs. Le propriétaire du projet a choisi de le laisser public et de le signaler, voir [LICENCE.md](../db/data/LICENCE.md).
- Les tests automatisés et les contrôles du sujet sont conformes. Le détail est dans la [recette](RECETTE.md#résultats).
- Node.js n'est pas installé sur le poste : toutes les commandes passent par Docker.
- Le dépôt distant est `origin`, sur GitHub.
- Tatoeba répond en 3 à 6 secondes. Pour l'oral, consulter avant la démonstration les mots prévus : leurs exemples restent en mémoire tant que l'API tourne. Passer à la base de charge vide cette mémoire : montrer la traduction avant les performances.
- Le 16 décembre, version 1.4.0, en réponse à l'événement « plusieurs millions d'enregistrements » : classeur paginé, index, recherche réécrite, traductions mémorisées. Données fictives, mesures et déroulé de la démonstration sont dans [PERFORMANCES.md](PERFORMANCES.md).
- Le 16 décembre, tests, recette et bascule vers la base de charge refaits avant l'oral : conformes, voir la [recette](RECETTE.md#résultats).
- Le 16 décembre, version 1.5.0 : onglet « Réviser », avec des flashcards et les résultats enregistrés par mot (voir les [spécifications](SPECIFICATIONS.md#révision)). Les deux bases sont migrées.
- **Retour arrière :** en cas de problème avec la 1.5.0, revenir au commit `c13a17b` (1.4.0), relancer `docker compose up -d --build api` et recharger l'extension. Ce code fonctionne avec la base migrée : aucune donnée à restaurer.
- Pour montrer la traduction indirecte : « imprimante » passe par « printer » et donne プリンタ.
- La base de charge est prête dans le volume `kotoba_perf-data` (environ 3 Go) et arrêtée. L'API utilise la base normale, déjà migrée.

## TODO

- [ ] Répéter la démonstration de performances, avec l'extension ouverte sur le compte de 20 000 mots.
- [ ] Préparer la démonstration orale et relire le code : chacun doit pouvoir expliquer tous les choix.

## VALIDATIONS

- [ ] Version 1.5.0, dans Firefox et Edge : recharger l'extension, puis faire une session dans chaque sens depuis l'onglet « Réviser », à la souris et au clavier (propriétaire du projet).
- [ ] Version 1.5.0, dans Firefox et Edge : `Alt+K`, clic droit sur un mot, export CSV depuis la fenêtre (le fichier doit être téléchargé même si elle se ferme) et ouverture dans Excel (propriétaire du projet).
- [ ] Mise en page du nouveau style, en thèmes clair et sombre, pour les onglets « Traduire », « Classeur » avec sa pagination et « Réviser » (choix, recto, verso, score), le compte et la page « Sources et confidentialité » dans Firefox et Edge (propriétaire du projet).
- [ ] Démarrage du projet par un autre groupe, sur sa machine, en suivant le README.

## BUGS

Aucun bug connu. Les limites assumées sont listées dans les [spécifications](SPECIFICATIONS.md#limites-connues).
