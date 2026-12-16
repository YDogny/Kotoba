# Architecture de Kotoba

## Vue d'ensemble

```mermaid
flowchart LR
    E["Extension<br/>(Firefox, Edge, Chrome)"] -->|HTTP + jeton de session| A["API<br/>Node.js, Express"]
    A -->|compte kotoba_api| D[("PostgreSQL")]
    A -->|anglais ↔ français| L["LibreTranslate"]
    A -->|phrases d'exemple| T["API Tatoeba<br/>(Internet)"]
```

L'API, PostgreSQL et LibreTranslate tournent dans Docker Compose. Seule l'API est joignable depuis la machine, sur `127.0.0.1`.

## Choix techniques

| Choix | Raison |
|---|---|
| Extension sans framework ni compilation | Une fenêtre à trois onglets : traduction, classeur et révision. Le dossier `extension/` se charge tel quel dans le navigateur. |
| Un seul manifeste V3 | Le même dossier fonctionne dans Firefox, Edge et Chrome. Le script d'arrière-plan, qui gère seulement le clic droit, y est déclaré deux fois : `scripts` pour Firefox, `service_worker` pour Edge et Chrome. |
| Le clic droit ouvre une petite fenêtre | Ouvrir le popup par programme ne fonctionne pas de la même façon dans tous les navigateurs. |
| Express, `pg` et `zod` | Requêtes SQL paramétrées et lisibles, validation explicite, peu de dépendances. |
| Jeton de session opaque plutôt que JWT | Une déconnexion l'invalide immédiatement en base. |
| Mots de passe hachés avec `scrypt` | Algorithme adapté aux mots de passe et fourni par Node.js. |
| Dictionnaire importé en base | Recherche rapide, sans dépendre d'un site externe pendant l'utilisation. |
| Classeur paginé, avec un index par compte et par date | Le temps de réponse reste court même avec des millions de lignes, voir [PERFORMANCES.md](PERFORMANCES.md). |
| Résultats de révision dans `saved_words` | Il n'y a qu'un résultat par mot enregistré, supprimé avec lui : une table à part n'apporterait qu'une jointure. L'historique daté de chaque réponse n'est pas conservé. |
| LibreTranslate auto-hébergé | Ni clé, ni quota, ni envoi des recherches à un service commercial. |

## Modèle relationnel

```mermaid
erDiagram
    users ||--o{ sessions : ouvre
    users ||--o{ saved_words : possede
    users ||--o{ tags : cree
    entries ||--|{ entry_forms : "s'ecrit"
    entries ||--|{ senses : signifie
    senses ||--|{ glosses : "se traduit"
    entries ||--o{ saved_words : "est enregistre"
    saved_words ||--o{ saved_examples : illustre
    saved_words ||--o{ saved_word_tags : porte
    tags ||--o{ saved_word_tags : classe

    users {
        int id PK
        text email UK
        text password_hash
        timestamptz created_at
    }
    sessions {
        bytea token_hash PK
        int user_id FK
        timestamptz expires_at
    }
    entries {
        int id PK
        boolean is_common
    }
    entry_forms {
        int entry_id PK, FK
        smallint position PK
        text kind
        text text
    }
    senses {
        int entry_id PK, FK
        smallint position PK
        text lang
        text_array parts_of_speech
    }
    glosses {
        int entry_id PK, FK
        smallint sense_position PK, FK
        smallint position PK
        text text
        text search_text
    }
    saved_words {
        int id PK
        int user_id FK
        int entry_id FK
        text translation
        text translation_origin
        text note
        int known_count
        int missed_count
        boolean needs_review
        timestamptz created_at
        timestamptz updated_at
    }
    saved_examples {
        int saved_word_id PK, FK
        smallint position PK
        text japanese
        text japanese_author
        text french
        text french_author
        int tatoeba_id
    }
    tags {
        int id PK
        int user_id FK
        text name
    }
    saved_word_tags {
        int saved_word_id PK, FK
        int tag_id PK, FK
        int user_id FK
    }
```

Le schéma SQL de référence est dans `db/init/`.

### Intégrité

- `saved_words` a une contrainte `UNIQUE (user_id, entry_id)` : un mot n'apparaît qu'une fois par classeur.
- `saved_word_tags` porte `user_id` dans ses deux clés étrangères composées, vers `saved_words (id, user_id)` et `tags (id, user_id)`. PostgreSQL garantit ainsi que le mot et l'étiquette ont le même propriétaire, même si l'API contient une erreur.
- Supprimer un utilisateur supprime ses sessions et son classeur. Supprimer une entrée du dictionnaire utilisée dans un classeur est refusé.

### Transaction

Enregistrer un mot écrit dans quatre tables : `saved_words`, `saved_examples`, `tags` et `saved_word_tags`. Ces écritures forment une seule action pour l'utilisateur. Sans transaction, un échec au troisième exemple laisserait une fiche incomplète, et un nouvel essai serait refusé comme doublon. Tout réussit donc ensemble, ou rien n'est conservé.

### Comptes PostgreSQL

| Compte | Usage | Droits |
|---|---|---|
| `postgres` | initialisation du conteneur | administrateur, jamais utilisé par l'API |
| `kotoba_api` | API | lecture du dictionnaire, lecture et écriture des données utilisateur |

## API

Les échanges sont en JSON. La session est transmise dans l'en-tête `Authorization: Bearer <jeton>`. Une erreur a la forme `{ "error": "message" }`.

| Route | Session | Rôle |
|---|---|---|
| `GET /health` | non | état de l'API et de la base |
| `POST /auth/register` | non | créer un compte et ouvrir une session |
| `POST /auth/login` | non | ouvrir une session |
| `POST /auth/logout` | oui | fermer la session |
| `DELETE /auth/account` | oui | supprimer le compte et son classeur, avec le mot de passe |
| `GET /search?q=` | non | traduire un mot |
| `GET /entries/:id/examples` | non | exemples d'un mot |
| `GET /words?q=&tag=&page=&size=` | oui | lister, rechercher et filtrer. Renvoie `{ words, total, page }`, avec 20 mots par page par défaut et 1 000 au plus. |
| `POST /words` | oui | enregistrer un mot |
| `PATCH /words/:id` | oui | modifier la traduction, la note ou les étiquettes |
| `DELETE /words/:id` | oui | supprimer un mot |
| `GET /reviews?tag=&needsReview=` | oui | tirer au plus 20 mots au hasard. Renvoie `{ words, total }`, où `total` compte les mots de la sélection. |
| `POST /reviews` | oui | enregistrer une réponse : `{ wordId, known }` |
| `GET /tags` | oui | lister les étiquettes utilisées |

| Code | Cas |
|---|---|
| 400 | donnée invalide |
| 401 | session absente ou expirée, identifiants incorrects |
| 403 | mot de passe incorrect pour supprimer le compte |
| 404 | ressource inexistante ou appartenant à un autre utilisateur |
| 409 | mot déjà enregistré, adresse déjà utilisée |
| 429 | trop d'essais de mot de passe |

## Sources de données

| Source | Contenu | Licence |
|---|---|---|
| [JMdict](https://www.edrdg.org/jmdict/j_jmdict.html), via [jmdict-simplified](https://github.com/scriptin/jmdict-simplified) | écritures, lectures, sens | CC BY-SA 4.0, EDRDG, sauf les traductions françaises. Voir [LICENCE.md](../db/data/LICENCE.md). |
| [Tatoeba](https://tatoeba.org) | phrases d'exemple | CC BY 2.0 FR ou CC0 1.0. Les auteurs sont cités. |
| [LibreTranslate](https://github.com/LibreTranslate/LibreTranslate) | traductions indirectes | AGPL-3.0, image officielle non modifiée |
