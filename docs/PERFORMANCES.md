# Performances avec 20 millions de lignes

**Question posée :** la base passe de quelques centaines à plusieurs millions d'enregistrements. Comment éviter que l'utilisateur le ressente ?

**Réponse courte :** avec 20,8 millions de lignes, un classeur de 20 000 mots s'ouvre en 21 ms au lieu de 1 036 ms, et la réponse pèse 11 Ko au lieu de 10,6 Mo. Pour un compte courant, rien ne change : il était déjà rapide, grâce aux index existants.

## Démonstration

À préparer à l'avance (environ 5 minutes et 3 Go de disque) :

```powershell
docker compose stop translate
docker compose --profile perf run --rm --build perf node perf/seed.js
```

Devant le public, mesurer avant et après (environ 3 minutes) :

```powershell
docker compose --profile perf run --rm perf node perf/bench.js
```

L'option `--explain` affiche aussi les plans d'exécution de PostgreSQL. LibreTranslate est arrêté pour lui laisser la mémoire ; le relancer ensuite avec `docker compose start translate`.

Pour ouvrir cette base dans l'extension :

```powershell
docker compose --profile perf up -d --wait db-perf
$env:KOTOBA_DB = 'db-perf'
docker compose up -d api
docker compose --profile perf run --rm perf node perf/demo.js
```

La dernière commande affiche l'adresse et un nouveau mot de passe pour le compte de 20 000 mots. Se déconnecter d'abord dans l'extension, car les sessions des deux bases sont différentes. Pour revenir à la base normale :

```powershell
Remove-Item Env:KOTOBA_DB
docker compose up -d api
docker compose --profile perf stop db-perf
```

Chaque changement de base recrée l'API et vide sa mémoire : les exemples et les traductions indirectes redeviennent lents à la première consultation. Ne pas interrompre `bench.js` : il supprime l'index au début et le recrée au milieu.

## 1. Données fictives

[seed.js](../api/perf/seed.js) remplit une base séparée, `db-perf`. Il refuse de s'exécuter ailleurs : les vrais classeurs ne sont jamais touchés.

| Table | Lignes |
|---|---|
| `saved_word_tags` | 6 987 175 |
| `saved_examples` | 6 987 174 |
| `saved_words` | 4 990 839 |
| `tags` | 300 000 |
| `users` et `sessions` | 50 000 chacune |
| Dictionnaire | environ 1,47 million |

- **Cohérentes :** vrais mots du dictionnaire avec leur vraie traduction, étiquettes plausibles, dates sur 44 jours. Les exemples portent l'auteur « Donnée fictive » pour ne pas être attribués à Tatoeba.
- **Réalistes :** 20 à 120 mots pour 99 % des comptes, 1 000 à 5 000 pour les autres, et 20 000 pour le compte de démonstration. Les mots sont insérés par date : ceux d'un même compte sont dispersés sur le disque, comme dans la réalité.
- **Vérifiées :** les clés étrangères sont suspendues pendant l'import, pour aller plus vite. Le script contrôle ensuite qu'il n'y a ni ligne orpheline ni étiquette d'un autre compte.

## 2. Requêtes à risque

| Requête | Constat | Décision |
|---|---|---|
| Lire le classeur | Tous les mots à chaque fois, avec 4 sous-requêtes par mot | Paginer, ajouter un index |
| Chercher ou filtrer dans le classeur | Examine tous les mots du compte | Réécrire, agrandir le cache |
| Ouvrir la fenêtre | Chargeait tout le classeur, même pour traduire un mot | Charger à l'ouverture de l'onglet |
| Traduction indirecte | LibreTranslate rappelé à chaque recherche, environ 1 s pour « 猫 » | Mémoriser |
| Chercher dans le dictionnaire | 0,8 ms pour « chat », 39 ms pour « a » ; cette table ne grandit pas | Rien à faire |
| Étiquettes, session, connexion | Environ 1 ms chacune avec les index existants | Rien à faire |

## 3. Optimisations

1. **Pagination.** L'API renvoie une page de 20 mots par défaut. Elle choisit d'abord les identifiants de la page, puis lit étiquettes et exemples pour ces 20 mots seulement, au lieu de 20 000.
2. **Index `(user_id, created_at DESC, id DESC)`.** Il donne les mots d'un compte déjà triés, sans lire la table. Seul, il fait passer l'ouverture paginée de 60 à 20 ms. Il occupe 193 Mo et se crée en 6 à 14 s, sans bloquer les enregistrements (`CONCURRENTLY`).
3. **Recherche en un seul passage.** La première version comptait les mots, puis cherchait la page : le filtre s'exécutait deux fois, pour environ 300 ms.
4. **Recherche sans relire le dictionnaire.** PostgreSQL parcourait les 500 000 écritures à chaque recherche. Il lit maintenant celles des mots du compte.
5. **Cache de PostgreSQL à 512 Mo.** Les mots du gros compte sont répartis sur 17 136 blocs, soit 134 Mo : plus que les 128 Mo par défaut. Avec le point 4, la recherche passe d'environ 190 à 150 ms.
6. **Traductions mémorisées par l'API** (5 000 textes au plus). Chercher « 猫 » prend 1,7 s la première fois, puis 14 ms.
7. **Extension.** Le classeur n'est chargé que si son onglet est ouvert, et les étiquettes ne sont plus redemandées à chaque frappe.

## 4. Résultats

Mesures du 16 décembre 2026 : 20 répétitions après un tour de chauffe, même base et même cache de 512 Mo des deux côtés. La durée couvre les requêtes SQL et la préparation du JSON, pas le réseau ni l'affichage. Le p95 est la durée que 95 % des mesures ne dépassent pas.

| Scénario | Médiane avant | Médiane après | Gain | p95 avant | p95 après | Réponse avant | Réponse après |
|---|---|---|---|---|---|---|---|
| **Compte de 20 000 mots** | | | | | | | |
| Ouvrir le classeur | 1 036 ms | 21 ms | × 50 | 1 255 ms | 37 ms | 10 590 Ko | 11 Ko |
| Dernière page | 1 013 ms | 19 ms | × 55 | 1 183 ms | 31 ms | 10 590 Ko | 11 Ko |
| Chercher « er » (fréquent) | 697 ms | 135 ms | × 5,2 | 792 ms | 183 ms | 2 950 Ko | 12 Ko |
| Chercher « 学校 » (rare) | 492 ms | 164 ms | × 3,0 | 560 ms | 209 ms | 3,9 Ko | 4,0 Ko |
| Chercher « zzz » (absent) | 555 ms | 155 ms | × 3,6 | 652 ms | 209 ms | 0 Ko | 0 Ko |
| Filtrer par étiquette | 664 ms | 149 ms | × 4,5 | 893 ms | 178 ms | 1 464 Ko | 12 Ko |
| **50 ouvertures simultanées** | 184 ms | 45 ms | × 4,1 | 905 ms | 63 ms | | |
| **Compte courant, 50 mots** | 3 à 6 ms | 1 à 5 ms | non significatif | 4 à 9 ms | 2 à 8 ms | 27 Ko au plus | 11 Ko au plus |

Les mots obtenus page par page sont identiques à ceux de l'ancienne version, dans le même ordre : `bench.js` le vérifie à chaque exécution. Les durées varient d'environ 20 % d'une exécution à l'autre.

**Plan d'exécution, ouverture du classeur de 20 000 mots :**

| | Avant | Après |
|---|---|---|
| Lecture des mots | `Parallel Bitmap Heap Scan` : 17 136 blocs de la table | `Index Only Scan` : 103 blocs de l'index |
| Tri | `Sort` de 20 000 mots | aucun tri de ces mots : l'index est déjà trié |
| Étiquettes, exemples, écritures | 20 000 fois chacun | 20 fois chacun |

**Révision (version 1.5.0) :** tirer 20 cartes dans le classeur de 20 000 mots prend 43 ms en médiane (p95 : 54 ms), et 69 ms dans une étiquette (p95 : 87 ms). Comme pour les pages, les détails ne sont lus que pour les mots tirés. La migration ajoute trois colonnes en 13 ms, car PostgreSQL ne réécrit pas les lignes existantes.

## 5. Limites et pistes écartées

- **La recherche reste proportionnelle à la taille du classeur.** Elle tourne autour de 200 ms au p95 pour 20 000 mots, un cas extrême. Elle ne dépend pas du nombre total d'utilisateurs.
- **Pagination par curseur :** plus rapide sur d'énormes listes, mais elle interdit « Page 2 sur 1 000 ». Ici, le parcours est limité à un classeur.
- **Index de recherche `pg_trgm` :** il travaille sur des groupes de 3 caractères, alors que beaucoup de mots japonais en ont 1 ou 2.
- **Partitionner les tables :** inutile tant que les index mènent directement aux lignes d'un compte.
- **Mesures sur un seul poste :** elles comparent deux versions, elles ne prédisent pas les durées d'un vrai serveur.
