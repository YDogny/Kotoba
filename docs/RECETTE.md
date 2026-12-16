# Recette

Contrôles demandés par le sujet, à refaire avant l'oral. Commandes pour PowerShell, depuis la racine du dépôt, services démarrés.

**Préparation :** créer un compte dans l'extension et enregistrer 猫 avec une étiquette.

## 1. Persistance

```powershell
docker compose rm -sf db
docker compose up -d
```

**Attendu :** le classeur contient toujours 猫. Les données sont dans le volume `db-data`, pas dans le conteneur.

## 2. Compte PostgreSQL limité

```powershell
docker compose exec db psql -U kotoba_api kotoba -c "SELECT count(*) FROM entries"
docker compose exec db psql -U kotoba_api kotoba -c "DROP TABLE saved_words"
```

**Attendu :** la première commande affiche 219426. La seconde échoue avec `must be owner of table saved_words`.

## 3. Sécurité de l'API, sans l'extension

```powershell
curl.exe -i http://127.0.0.1:3210/words
curl.exe -i -X POST http://127.0.0.1:3210/auth/register -H "Content-Type: application/json" -d "{}"
curl.exe -i "http://127.0.0.1:3210/search?q=%27%3B%20DROP%20TABLE%20users%3B%20--"
```

**Attendu :** 401 sans session, 400 pour une donnée invalide, 200 avec une liste vide pour l'injection. Aucune table n'est modifiée.

L'accès au classeur d'un autre utilisateur est couvert par le test `CLAS-09`.

## 4. Contraintes

Ces commandes utilisent le compte administrateur : c'est bien PostgreSQL qui refuse, pas l'API.

```powershell
docker compose exec db psql -U postgres kotoba -c "INSERT INTO saved_words (user_id, entry_id, translation, translation_origin) SELECT user_id, entry_id, 'doublon', 'direct' FROM saved_words LIMIT 1"
docker compose exec db psql -U postgres kotoba -c "WITH u AS (INSERT INTO users (email, password_hash) VALUES ('autre@example.org', 'x') RETURNING id), t AS (INSERT INTO tags (user_id, name) SELECT id, 'intrus' FROM u RETURNING id) INSERT INTO saved_word_tags (saved_word_id, tag_id, user_id) SELECT w.id, t.id, w.user_id FROM t, (SELECT id, user_id FROM saved_words LIMIT 1) w"
docker compose exec db psql -U postgres kotoba -c "DELETE FROM entries WHERE id IN (SELECT entry_id FROM saved_words)"
```

**Attendu :**

1. Doublon refusé par `saved_words_user_entry_unique`.
2. Association à l'étiquette d'un autre utilisateur refusée par `saved_word_tags_tag_fk`. L'utilisateur fictif « autre » n'est pas conservé : toute la commande est annulée.
3. Suppression refusée par `saved_words_entry_fk`.

## 5. Transaction

```powershell
docker compose --profile test run --rm tests node --test --test-name-pattern="CLAS-02" test/words.test.js
```

**Attendu :** le test passe. Il écrit le mot et un premier exemple, puis provoque le refus du second. Les quatre tables restent vides, et un nouvel essai réussit.

## 6. Services externes en panne

```powershell
docker compose stop translate
docker compose restart api
```

Le redémarrage vide les traductions mémorisées par l'API. Sans lui, un mot déjà cherché reste traduit en français.

**Attendu :** chercher インターネット affiche « Internet » avec la mention « Sens en anglais : traduction française indisponible ». Relancer ensuite avec `docker compose start translate`.

## Résultats

| Date | Contrôle | Résultat |
|---|---|---|
| 15/12/2026 | Clone vierge, commandes du README | Conforme |
| 15/12/2026 | Contrôles 1 à 6, au niveau de l'API et de PostgreSQL | Conformes |
| 15/12/2026 | Tests automatisés | 62 réussis sur 62 |
| 15/12/2026 | Tests automatisés, après l'ajout du rōmaji | 69 réussis sur 69 |
| 15/12/2026 | Parcours complet de l'extension, automatisé dans Firefox 162 et Chromium 156, avant le changement de style | Conforme |
| 15/12/2026 | Version 1.2.0 : tests automatisés | 74 réussis sur 74 |
| 15/12/2026 | Version 1.2.0 : migration lancée deux fois sur une base existante | Conforme, aucune donnée perdue |
| 15/12/2026 | Version 1.2.0 : manifeste contrôlé par `addons-linter` (Mozilla) | 0 erreur, 3 avertissements sans effet |
| 15/12/2026 | Version 1.2.0 : raccourci déclaré, clic droit, traduction et pages dans Chromium 159 | Conforme |
| 15/12/2026 | Version 1.2.0 : export CSV, écoute et suppression de compte, dans un navigateur simulé | Conforme |
| 15/12/2026 | Version 1.2.1 : retrait de l'écoute, traduction et pages dans Chromium 159 | Conforme |
| 15/12/2026 | Version 1.3.0 : connexion, recherche, filtre, modification, suppression et export depuis l'onglet « Classeur », dans un navigateur simulé | Conforme |
| 15/12/2026 | Version 1.3.1 : ouverture et fermeture du compte depuis chaque onglet, dans un navigateur simulé | Conforme |
| 15/12/2026 | ZIP de GitHub, sur le même poste : création de la base, import du dictionnaire, API et recherche (images déjà téléchargées, LibreTranslate non lancé) | Conforme |
| 16/12/2026 | Version 1.4.0 : tests automatisés | 79 réussis sur 79 |
| 16/12/2026 | Version 1.4.0 : migration lancée deux fois sur la base de charge, une fois sur la base normale | Conforme |
| 16/12/2026 | Version 1.4.0 : mesures avant/après sur 20,8 millions de lignes | Conforme, voir [PERFORMANCES.md](PERFORMANCES.md) |
| 16/12/2026 | Version 1.4.0 : pages, taille, recherche, filtre, suppression et export de 20 000 mots, dans un navigateur simulé relié à la vraie API | Conforme |
| 16/12/2026 | Version 1.4.0, avant l'oral : tests automatisés | 79 réussis sur 79 |
| 16/12/2026 | Version 1.4.0, avant l'oral : contrôles 1 à 6, au niveau de l'API et de PostgreSQL | Conformes. Contrôle 6 complété : l'API doit être redémarrée avant la recherche. |
| 16/12/2026 | Version 1.4.0, avant l'oral : `bench.js`, bascule vers la base de charge, connexion au compte de 20 000 mots et retour | Conforme. Ouverture du classeur : 1 114 ms avant, 21 ms après. Une recherche atteint 239 ms au p95, un peu plus que les 200 ms visés par PERF-02. |
| 16/12/2026 | Version 1.5.0 : tests automatisés, dont 8 pour la révision | 87 réussis sur 87 |
| 16/12/2026 | Version 1.5.0 : migration lancée deux fois sur la base normale et sur la base de charge | Conforme, aucune donnée perdue, 13 ms avec 5 millions de mots |
| 16/12/2026 | Version 1.5.0 : `bench.js` après la migration | Conforme, aucune régression du classeur |
| 16/12/2026 | Version 1.5.0 : onglet « Réviser » dans un navigateur simulé relié à la vraie API : deux sens, étiquette, score, mots ratés, changement d'onglet, panne, mot supprimé, session expirée et déconnexion | Conforme |
| À faire | Parcours à la main et mise en page dans Firefox et Edge | |
